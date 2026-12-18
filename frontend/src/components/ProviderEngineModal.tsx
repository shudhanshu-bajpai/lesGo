"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Database,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { wayloApi } from "@/lib/api";
import type { ProviderStatusResponse } from "@/types/waylo";

interface ProviderEngineModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function ProviderEngineModal({ open, onClose, onNotify }: ProviderEngineModalProps) {
  const [status, setStatus] = useState<ProviderStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await wayloApi.getProviderStatus();
      setStatus(res);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  if (!open) return null;

  async function switchMode(mode: "mock" | "live") {
    const res = await wayloApi.setProviderMode(mode);
    setStatus(res);
    onNotify(
      mode === "live"
        ? "Provider mode set to Live Sandbox (graceful mock fallback active if keys unset)"
        : "Provider mode set to Mock Seed"
    );
  }

  async function clearCache() {
    const res = await wayloApi.clearProviderCache();
    setStatus(res);
    onNotify("Cleared provider TTL cache");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
              <Cpu className="h-3.5 w-3.5" />
              Adapter &amp; Cache Telemetry
            </span>
            <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
              Travel Provider Engine &amp; TTL Cache
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {status ? (
          <div className="mt-4 space-y-4">
            {/* Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Active Adapter Mode
                </p>
                <p className="text-[11px] text-slate-500">
                  Flights: <span className="font-mono">{status.last_flight_source}</span> · Hotels:{" "}
                  <span className="font-mono">{status.last_hotel_source}</span>
                </p>
              </div>
              <div className="flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-900">
                {(["mock", "live"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => switchMode(m)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold uppercase transition ${
                      status.mode === m
                        ? "bg-white text-slate-900 shadow-xs dark:bg-teal-600 dark:text-white"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Provider Readiness Badges */}
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              {[
                { label: "Open-Meteo", ready: status.open_meteo_enabled, note: "Live Weather" },
                { label: "Amadeus API", ready: status.amadeus_configured, note: "Flight Sandbox" },
                { label: "Duffel v2", ready: status.duffel_configured, note: "Air Offers" },
              ].map((p) => (
                <div
                  key={p.label}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">{p.label}</span>
                    {p.ready ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <XCircle className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {p.ready ? `${p.note} · Ready` : "Add key in backend/.env"}
                  </p>
                </div>
              ))}
            </div>

            {status.last_fallback_reason && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                Fallback note: {status.last_fallback_reason}
              </p>
            )}

            {/* TTL Cache Telemetry */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <Database className="h-3.5 w-3.5 text-teal-600" />
                  Supplier Quote TTL Cache ({status.cache.ttl_seconds}s TTL)
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={load}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    title="Refresh telemetry"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={clearCache}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-2 text-center font-mono text-xs">
                <div className="rounded-xl bg-white p-2.5 dark:bg-slate-900">
                  <span className="block font-sans text-[10px] text-slate-400">Hit Rate</span>
                  <span className="font-bold text-teal-600 dark:text-teal-400">
                    {status.cache.hit_rate_pct}%
                  </span>
                </div>
                <div className="rounded-xl bg-white p-2.5 dark:bg-slate-900">
                  <span className="block font-sans text-[10px] text-slate-400">Hits</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {status.cache.hits}
                  </span>
                </div>
                <div className="rounded-xl bg-white p-2.5 dark:bg-slate-900">
                  <span className="block font-sans text-[10px] text-slate-400">Misses</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {status.cache.misses}
                  </span>
                </div>
                <div className="rounded-xl bg-white p-2.5 dark:bg-slate-900">
                  <span className="block font-sans text-[10px] text-slate-400">Cached</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {status.cache.entries}
                  </span>
                </div>
              </div>
            </div>

            <p className="font-mono text-[11px] text-slate-400">
              See backend/.env.example for LESGO_AMADEUS_CLIENT_ID, LESGO_AMADEUS_CLIENT_SECRET &amp;
              LESGO_DUFFEL_TOKEN.
            </p>
          </div>
        ) : (
          <div className="mt-4 h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
        )}
      </div>
    </div>
  );
}
