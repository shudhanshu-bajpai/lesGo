"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import type { RadarState } from "@/types/waylo";

interface LiveLeafletMapProps {
  radar: RadarState;
  onSetMeetup: (payload: { label: string; lat: number; lng: number; x?: number; y?: number }) => void;
}

export function LiveLeafletMap({ radar, onSetMeetup }: LiveLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSetMeetupRef = useRef(onSetMeetup);

  useEffect(() => {
    onSetMeetupRef.current = onSetMeetup;
  }, [onSetMeetup]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [radar.center_lat, radar.center_lng],
      zoom: 13,
      zoomControl: true,
    });

    // Clean, free OpenStreetMap / CartoDB Voyager tiles (no API key needed)
    L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
      attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
      maxZoom: 19,
    }).addTo(map);

    map.on("click", (ev: L.LeafletMouseEvent) => {
      onSetMeetupRef.current({
        label: `Custom Pin (${ev.latlng.lat.toFixed(3)}, ${ev.latlng.lng.toFixed(3)})`,
        lat: Number(ev.latlng.lat.toFixed(5)),
        lng: Number(ev.latlng.lng.toFixed(5)),
      });
    });

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [radar.center_lat, radar.center_lng]);

  // Recenter smoothly when destination changes
  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.setView([radar.center_lat, radar.center_lng], 13, { animate: true });
    }
  }, [radar.destination, radar.center_lat, radar.center_lng]);

  // Render landmarks, Meetup Pin, polylines, and squad member markers
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 1. Meetup Pin ring + golden flag marker
    L.circle([radar.meetup_pin.lat, radar.meetup_pin.lng], {
      radius: 220,
      color: "#f59e0b",
      fillColor: "#f59e0b",
      fillOpacity: 0.14,
      weight: 1.5,
      dashArray: "4 4",
    }).addTo(group);

    const meetupIcon = L.divIcon({
      className: "lesgo-meetup-pin",
      html: `<div style="display:flex;align-items:center;gap:4px;background:#f59e0b;color:#0f172a;font-weight:700;font-size:11px;padding:4px 9px;border-radius:9999px;border:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.3);white-space:nowrap;">★ ${radar.meetup_pin.label}</div>`,
      iconSize: [140, 28],
      iconAnchor: [70, 14],
    });
    L.marker([radar.meetup_pin.lat, radar.meetup_pin.lng], { icon: meetupIcon }).addTo(group);

    // 2. Clickable Landmarks
    radar.landmarks.forEach((lm) => {
      const isMeetup =
        Math.abs(lm.lat - radar.meetup_pin.lat) < 0.0004 &&
        Math.abs(lm.lng - radar.meetup_pin.lng) < 0.0004;
      if (isMeetup) return;

      const lmIcon = L.divIcon({
        className: "lesgo-landmark-pin",
        html: `<div style="background:#0f172a;color:#e2e8f0;font-size:10px;font-weight:600;padding:3px 7px;border-radius:9999px;border:1.5px solid #64748b;box-shadow:0 2px 6px rgba(0,0,0,0.25);white-space:nowrap;cursor:pointer;">${lm.name}</div>`,
        iconSize: [120, 22],
        iconAnchor: [60, 11],
      });
      const marker = L.marker([lm.lat, lm.lng], { icon: lmIcon }).addTo(group);
      marker.on("click", () => {
        onSetMeetupRef.current({
          label: lm.name,
          lat: lm.lat,
          lng: lm.lng,
          x: lm.x,
          y: lm.y,
        });
      });
    });

    // 3. Squad Member Markers + Dashed Lines to Meetup Pin
    radar.members.forEach((member) => {
      if (member.ghost_mode) return;

      L.polyline(
        [
          [member.lat, member.lng],
          [radar.meetup_pin.lat, radar.meetup_pin.lng],
        ],
        {
          color: member.color,
          weight: 2,
          opacity: 0.45,
          dashArray: "5 5",
        }
      ).addTo(group);

      const memberIcon = L.divIcon({
        className: "lesgo-member-pin",
        html: `<div style="display:flex;align-items:center;gap:5px;background:${member.color};color:#ffffff;font-weight:700;font-size:11px;padding:4px 8px;border-radius:9999px;border:2px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.32);white-space:nowrap;"><span>${member.initials}</span><span style="font-weight:600;font-size:10px;opacity:0.95;">${member.name}</span></div>`,
        iconSize: [86, 28],
        iconAnchor: [43, 14],
      });
      const mMarker = L.marker([member.lat, member.lng], { icon: memberIcon }).addTo(group);
      mMarker.bindPopup(
        `<div style="font-size:12px;line-height:1.4"><strong>${member.name}</strong><br/>${member.status}<br/><span style="color:#0d9488;font-weight:600">${member.distance_to_meetup} · ${member.eta_label}</span><br/><small>Battery ${member.battery_percent}%</small></div>`
      );
    });
  }, [radar]);

  return (
    <div
      ref={containerRef}
      className="h-[360px] w-full overflow-hidden rounded-xl border border-slate-700/80"
    />
  );
}
