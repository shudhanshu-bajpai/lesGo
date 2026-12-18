"use client";

import { useEffect, useState } from "react";
import {
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  Sun,
  Zap,
} from "lucide-react";
import { wayloApi } from "@/lib/api";
import type { DestinationWeatherResponse } from "@/types/waylo";

interface WeatherForecastStripProps {
  destination: string;
  days: number;
  onAutoReplanRain: (day: number) => void;
}

function WeatherIcon({ code }: { code: number }) {
  if (code >= 95) return <CloudLightning className="h-5 w-5 text-amber-500" />;
  if (code >= 51) return <CloudRain className="h-5 w-5 text-sky-500" />;
  if (code >= 3) return <Cloud className="h-5 w-5 text-slate-400" />;
  if (code === 2) return <CloudSun className="h-5 w-5 text-amber-400" />;
  return <Sun className="h-5 w-5 text-amber-500" />;
}

export function WeatherForecastStrip({
  destination,
  days,
  onAutoReplanRain,
}: WeatherForecastStripProps) {
  const [weather, setWeather] = useState<DestinationWeatherResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    wayloApi
      .getWeather(destination, Math.min(10, Math.max(2, days)))
      .then((res) => {
        if (active) setWeather(res);
      })
      .catch(() => {
        if (active) setWeather(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [destination, days]);

  if (loading && !weather) {
    return (
      <div className="h-32 animate-pulse rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" />
    );
  }

  if (!weather) return null;

  const hasRainAlert = weather.rain_alert_days.length > 0;

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              Live Weather Forecast · {weather.destination}
            </p>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {weather.source === "live_open_meteo" ? "Open-Meteo Live" : "Seasonal Baseline"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{weather.recommendation}</p>
        </div>

        {hasRainAlert && (
          <button
            type="button"
            onClick={() => onAutoReplanRain(weather.rain_alert_days[0])}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700"
          >
            <Zap className="h-3.5 w-3.5" />
            Auto-Replan Day {weather.rain_alert_days[0]} Rain
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {weather.days.map((d) => (
          <div
            key={d.day}
            className={`rounded-2xl border p-3.5 transition ${
              d.is_rain_alert
                ? "border-amber-300 bg-amber-50/60 dark:border-amber-800/80 dark:bg-amber-950/25"
                : "border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50"
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">Day {d.day}</p>
                <p className="font-mono text-[10px] text-slate-400">{d.date.slice(5)}</p>
              </div>
              <WeatherIcon code={d.weather_code} />
            </div>

            <p className="mt-2 truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
              {d.condition}
            </p>

            <div className="mt-2 flex items-center justify-between font-mono text-[11px]">
              <span className="font-bold text-slate-900 tabular-nums dark:text-white">
                {Math.round(d.temp_max_c)}°
                <span className="font-normal text-slate-400">/{Math.round(d.temp_min_c)}°C</span>
              </span>
              <span
                className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
                  d.is_rain_alert
                    ? "text-amber-700 dark:text-amber-300"
                    : "text-sky-600 dark:text-sky-400"
                }`}
              >
                <Droplets className="h-3 w-3" />
                {d.rain_probability_pct}%
              </span>
            </div>

            {d.is_rain_alert && (
              <button
                type="button"
                onClick={() => onAutoReplanRain(d.day)}
                className="mt-2 w-full rounded-lg bg-amber-600/15 py-1 text-[10px] font-bold text-amber-800 transition hover:bg-amber-600 hover:text-white dark:text-amber-200"
              >
                Swap Outdoor Stops →
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
