"use client";

import { useState } from "react";
import {
  Camera,
  Car,
  Clock,
  CloudRain,
  Compass,
  KeyRound,
  LogOut,
  MapPin,
  Plane,
  Sun,
  Utensils,
} from "lucide-react";
import { formatInr } from "@/lib/api";
import type { ItineraryItem } from "@/types/waylo";

interface ItineraryTimelineProps {
  items: ItineraryItem[];
}

const CATEGORY_META: Record<
  ItineraryItem["category"],
  { icon: typeof Plane; nodeBg: string; badge: string }
> = {
  flight: {
    icon: Plane,
    nodeBg: "bg-sky-500 text-white",
    badge: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
  },
  transfer: {
    icon: Car,
    nodeBg: "bg-amber-500 text-white",
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  },
  checkin: {
    icon: KeyRound,
    nodeBg: "bg-teal-600 text-white",
    badge: "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300",
  },
  checkout: {
    icon: LogOut,
    nodeBg: "bg-slate-600 text-white",
    badge: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  sightseeing: {
    icon: Camera,
    nodeBg: "bg-violet-600 text-white",
    badge: "bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-300",
  },
  activity: {
    icon: Compass,
    nodeBg: "bg-emerald-600 text-white",
    badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  },
  food: {
    icon: Utensils,
    nodeBg: "bg-rose-500 text-white",
    badge: "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
  },
};

export function ItineraryTimeline({ items }: ItineraryTimelineProps) {
  const days = Array.from(new Set(items.map((item) => item.day))).sort((a, b) => a - b);
  const [selectedDay, setSelectedDay] = useState<number | "all">("all");

  const visibleDays = selectedDay === "all" ? days : days.filter((d) => d === selectedDay);

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            Operational Itinerary
          </p>
          <h2 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Coordinated Day-by-Day Schedule
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Flights, airport pickups, check-in windows, and local stops synced together.
          </p>
        </div>

        {/* Day Filter Pills */}
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setSelectedDay("all")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              selectedDay === "all"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            All Days
          </button>
          {days.map((day) => (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                selectedDay === day
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              Day {day}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 space-y-8">
        {visibleDays.map((day) => {
          const dayItems = items.filter((item) => item.day === day);
          return (
            <div key={day}>
              <div className="mb-4 flex items-center gap-3">
                <span className="rounded-full bg-slate-900 px-3.5 py-1 text-xs font-bold text-white dark:bg-teal-600">
                  Day {day}
                </span>
                <span className="text-xs font-medium text-slate-400">
                  {dayItems.length} scheduled stop{dayItems.length > 1 ? "s" : ""}
                </span>
                <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
              </div>

              <div className="relative space-y-3 pl-6 before:absolute before:bottom-4 before:left-[15px] before:top-4 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                {dayItems.map((item) => {
                  const meta = CATEGORY_META[item.category];
                  const Icon = meta.icon;
                  const isChanged = item.status === "adjusted" || item.status === "swapped";

                  return (
                    <div key={item.id} className="relative">
                      {/* Timeline Node */}
                      <div
                        className={`absolute -left-6 top-4 flex h-8 w-8 items-center justify-center rounded-full ring-4 ring-white dark:ring-slate-900 ${meta.nodeBg}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>

                      <div
                        className={`ml-5 rounded-2xl border p-4 transition ${
                          isChanged
                            ? "border-amber-300 bg-amber-50/60 dark:border-amber-800/80 dark:bg-amber-950/25"
                            : "border-slate-200/80 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-slate-700 tabular-nums dark:text-slate-200">
                                <Clock className="h-3.5 w-3.5 text-slate-400" />
                                {item.start_time} – {item.end_time}
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${meta.badge}`}
                              >
                                {item.category}
                              </span>
                              {item.status !== "scheduled" && (
                                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">
                                  {item.status}
                                </span>
                              )}
                            </div>

                            <h3 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                              {item.title}
                            </h3>

                            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                {item.location}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                {item.is_outdoor ? (
                                  <>
                                    <Sun className="h-3.5 w-3.5 text-amber-500" />
                                    Outdoor
                                  </>
                                ) : (
                                  <>
                                    <CloudRain className="h-3.5 w-3.5 text-sky-500" />
                                    Weather-safe
                                  </>
                                )}
                              </span>
                            </div>

                            {item.notes && (
                              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                                {item.notes}
                              </p>
                            )}
                          </div>

                          {item.estimated_cost_inr > 0 && (
                            <span className="rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-800 shadow-xs ring-1 ring-slate-200/80 tabular-nums dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-800">
                              {formatInr(item.estimated_cost_inr)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
