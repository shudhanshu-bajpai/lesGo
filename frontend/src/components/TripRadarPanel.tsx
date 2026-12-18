"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import {
  BatteryMedium,
  Bell,
  Compass,
  EyeOff,
  Flag,
  LocateFixed,
  Map as MapIcon,
  Play,
  Radar,
  Radio,
  Shield,
  Square,
  Users,
} from "lucide-react";
import { getRadarWsUrl } from "@/lib/api";
import type { RadarState, TripPlanResponse } from "@/types/waylo";

const LiveLeafletMap = dynamic(
  () => import("@/components/LiveLeafletMap").then((mod) => mod.LiveLeafletMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[360px] w-full items-center justify-center rounded-xl bg-slate-900 text-xs text-slate-400">
        Loading OpenStreetMap tiles...
      </div>
    ),
  }
);

interface TripRadarPanelProps {
  plan: TripPlanResponse;
  onNotify: (msg: string) => void;
}

const QUICK_STATUSES = ["At Hotel", "En Route", "At Meetup", "Need Cab"];

export function TripRadarPanel({ plan, onNotify }: TripRadarPanelProps) {
  const [radar, setRadar] = useState<RadarState | null>(null);
  const [wsStatus, setWsStatus] = useState<"connecting" | "live" | "offline">("connecting");
  const [viewMode, setViewMode] = useState<"map" | "radar">("map");
  const [simulating, setSimulating] = useState(false);
  const [gpsActive, setGpsActive] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const notifyRef = useRef(onNotify);

  useEffect(() => {
    notifyRef.current = onNotify;
  }, [onNotify]);

  useEffect(() => {
    const url = getRadarWsUrl(plan.trip_id, plan.destination);
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => setWsStatus("live");
    ws.onclose = () => setWsStatus("offline");
    ws.onerror = () => setWsStatus("offline");
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "state") {
          setRadar(msg.payload as RadarState);
        } else if (msg.type === "ping_ack") {
          notifyRef.current(msg.payload.message);
        }
      } catch {
        // Ignore malformed frames
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [plan.trip_id, plan.destination]);

  useEffect(() => {
    if (!simulating) return;
    const id = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "simulate_step" }));
      }
    }, 1800);
    return () => window.clearInterval(id);
  }, [simulating]);

  function sendEvent(payload: Record<string, unknown>) {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }

  function handleShareRealGps() {
    if (!("geolocation" in navigator)) {
      onNotify("Browser Geolocation is not available on this device.");
      return;
    }
    setGpsActive(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        const x = 20 + (Math.abs(pos.coords.longitude * 1000) % 60);
        const y = 20 + (Math.abs(pos.coords.latitude * 1000) % 60);
        sendEvent({
          type: "update_self",
          lat,
          lng,
          x,
          y,
          status: "Live GPS Synced",
          ghost_mode: false,
        });
        onNotify(
          `Real GPS synced (${lat}, ${lng} ±${Math.round(pos.coords.accuracy)}m) to room ${plan.trip_id}`
        );
      },
      () => {
        setGpsActive(false);
        onNotify("Location permission declined — using simulated destination coordinates.");
      }
    );
  }

  const selfMember = radar?.members.find((m) => m.is_self);

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              <Radio className="h-3.5 w-3.5" />
              Live Squad Map &amp; Radar
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                wsStatus === "live"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  wsStatus === "live" ? "animate-pulse bg-emerald-500" : "bg-slate-400"
                }`}
              />
              {wsStatus === "live"
                ? `WebSocket Live · ${plan.trip_id}`
                : wsStatus === "connecting"
                  ? "Connecting WebSocket..."
                  : "Reconnecting..."}
            </span>
          </div>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Track Your Travel Group on a Live Map
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Real OpenStreetMap tiles + Haversine distance/ETA over FastAPI WebSockets. Click any
            landmark or anywhere on the map to drop the Meetup Pin.
          </p>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Map vs Tactical Radar Toggle */}
          <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setViewMode("map")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                viewMode === "map"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400"
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              Real Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode("radar")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                viewMode === "radar"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400"
              }`}
            >
              <Radar className="h-3.5 w-3.5" />
              Radar
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSimulating((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              simulating
                ? "bg-amber-600 text-white hover:bg-amber-700"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            }`}
          >
            {simulating ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {simulating ? "Stop Movement" : "Simulate Squad"}
          </button>

          <button
            type="button"
            onClick={handleShareRealGps}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              gpsActive
                ? "bg-teal-600 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            }`}
          >
            <LocateFixed className="h-3.5 w-3.5" />
            {gpsActive ? "GPS Synced" : "My Real GPS"}
          </button>

          {selfMember && (
            <button
              type="button"
              onClick={() =>
                sendEvent({ type: "update_self", ghost_mode: !selfMember.ghost_mode })
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                selfMember.ghost_mode
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              }`}
            >
              <EyeOff className="h-3.5 w-3.5" />
              {selfMember.ghost_mode ? "Ghost ON" : "Ghost Mode"}
            </button>
          )}
        </div>
      </div>

      {!radar ? (
        <div className="mt-6 h-80 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Real OpenStreetMap Leaflet Map OR Tactical SVG Radar */}
          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 p-4 text-white shadow-inner">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-teal-300">
                  <Compass className="h-4 w-4" />
                  {radar.destination} ({radar.center_lat.toFixed(3)}, {radar.center_lng.toFixed(3)})
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-amber-200">
                  <Flag className="h-3 w-3" />
                  Meetup: {radar.meetup_pin.label}
                </span>
              </div>

              {viewMode === "map" ? (
                <LiveLeafletMap
                  radar={radar}
                  onSetMeetup={(pin) => {
                    sendEvent({
                      type: "set_meetup",
                      label: pin.label,
                      lat: pin.lat,
                      lng: pin.lng,
                      ...(pin.x !== undefined ? { x: pin.x, y: pin.y } : {}),
                    });
                    onNotify(`Meetup Pin moved to ${pin.label}`);
                  }}
                />
              ) : (
                <svg
                  viewBox="0 0 100 100"
                  className="aspect-[16/11] w-full rounded-xl bg-gradient-to-br from-slate-900 via-slate-950 to-teal-950/60"
                >
                  <defs>
                    <pattern id="radar-grid" width="10" height="10" patternUnits="userSpaceOnUse">
                      <path
                        d="M 10 0 L 0 0 0 10"
                        fill="none"
                        stroke="rgba(148,163,184,0.09)"
                        strokeWidth="0.3"
                      />
                    </pattern>
                  </defs>
                  <rect width="100" height="100" fill="url(#radar-grid)" />
                  <circle
                    cx={radar.meetup_pin.x}
                    cy={radar.meetup_pin.y}
                    r="14"
                    fill="none"
                    stroke="rgba(20,184,166,0.22)"
                    strokeWidth="0.4"
                    strokeDasharray="1.5 1.5"
                  />
                  <circle
                    cx={radar.meetup_pin.x}
                    cy={radar.meetup_pin.y}
                    r="28"
                    fill="none"
                    stroke="rgba(20,184,166,0.12)"
                    strokeWidth="0.4"
                  />

                  {radar.landmarks.map((lm) => {
                    const isMeetup =
                      Math.abs(lm.x - radar.meetup_pin.x) < 1 &&
                      Math.abs(lm.y - radar.meetup_pin.y) < 1;
                    return (
                      <g
                        key={lm.id}
                        onClick={() => {
                          sendEvent({
                            type: "set_meetup",
                            label: lm.name,
                            x: lm.x,
                            y: lm.y,
                            lat: lm.lat,
                            lng: lm.lng,
                          });
                          onNotify(`Meetup Pin moved to ${lm.name}`);
                        }}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={lm.x}
                          cy={lm.y}
                          r={isMeetup ? "3.2" : "1.9"}
                          fill={isMeetup ? "#f59e0b" : "#334155"}
                          stroke={isMeetup ? "#fef3c7" : "#94a3b8"}
                          strokeWidth="0.5"
                        />
                        <text
                          x={lm.x}
                          y={lm.y + 5.5}
                          textAnchor="middle"
                          fill={isMeetup ? "#fde68a" : "#94a3b8"}
                          fontSize="2.7"
                          fontWeight={isMeetup ? "700" : "500"}
                        >
                          {lm.name}
                        </text>
                      </g>
                    );
                  })}

                  {radar.members.map((member) => {
                    if (member.ghost_mode) return null;
                    return (
                      <g key={member.id} className="transition-all duration-700">
                        <line
                          x1={member.x}
                          y1={member.y}
                          x2={radar.meetup_pin.x}
                          y2={radar.meetup_pin.y}
                          stroke={member.color}
                          strokeOpacity="0.28"
                          strokeWidth="0.4"
                          strokeDasharray="1 1"
                        />
                        <circle
                          cx={member.x}
                          cy={member.y}
                          r="4.2"
                          fill={member.color}
                          fillOpacity="0.22"
                        />
                        <circle
                          cx={member.x}
                          cy={member.y}
                          r="2.7"
                          fill={member.color}
                          stroke="#ffffff"
                          strokeWidth="0.6"
                        />
                        <text
                          x={member.x}
                          y={member.y - 4}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="2.8"
                          fontWeight="700"
                        >
                          {member.name}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-teal-400" />
                  {radar.sharing_scope}
                </span>
                <span>Click any landmark or tap the map to move Meetup Pin</span>
              </div>
            </div>
          </div>

          {/* Right: Squad Roster & Quick Status */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Users className="h-3.5 w-3.5" />
                  Squad Live Status ({radar.members.length})
                </p>
                <span className="text-[11px] text-slate-400">
                  Updated {radar.meetup_pin.updated_at}
                </span>
              </div>

              {radar.members.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="flex items-center gap-3">
                    <div
                      style={{ backgroundColor: member.ghost_mode ? "#64748b" : member.color }}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold text-white"
                    >
                      {member.initials}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {member.name}
                        </p>
                        <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800">
                          {member.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {member.ghost_mode
                          ? "Location paused by user"
                          : `${member.distance_to_meetup} · ${member.eta_label}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                      <BatteryMedium className="h-3.5 w-3.5" />
                      {member.battery_percent}%
                    </span>
                    {!member.is_self && (
                      <button
                        type="button"
                        onClick={() => sendEvent({ type: "ping", member_id: member.id })}
                        title={`Ping ${member.name}`}
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-teal-500 hover:text-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        <Bell className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Broadcast Your Quick Status
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {QUICK_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      sendEvent({ type: "update_self", status: st, ghost_mode: false });
                      onNotify(`Status updated to "${st}"`);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      selfMember?.status === st
                        ? "bg-teal-600 text-white"
                        : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
