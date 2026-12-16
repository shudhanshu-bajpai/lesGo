"use client";

import { formatInr } from "@/lib/api";
import type { ItineraryItem } from "@/types/waylo";

interface ItineraryTimelineProps {
  items: ItineraryItem[];
}

const CATEGORY_STYLE: Record<ItineraryItem["category"], string> = {
  flight: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
  transfer: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  checkin: "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300",
  checkout: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  sightseeing: "bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-300",
  activity: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  food: "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
};

const STATUS_STYLE: Record<ItineraryItem["status"], string> = {
  scheduled: "hidden",
  adjusted: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30",
  swapped: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30",
  cancelled: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30",
};

export function ItineraryTimeline({ items }: ItineraryTimelineProps) {
  const days = Array.from(new Set(items.map((item) => item.day))).sort((a, b) => a - b);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
          Operational Itinerary
        </p>
        <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
          Day-by-Day Coordinated Schedule
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Flights, airport transfers, hotel check-in, and sightseeing synced into one timeline.
        </p>
      </div>

      <div className="space-y-6">
        {days.map((day) => {
          const dayItems = items.filter((item) => item.day === day);
          return (
            <div key={day}>
              <div className="mb-3 flex items-center gap-2">
                <span className="rounded-full bg-slate-900 px-3 py-0.5 text-xs font-bold text-white dark:bg-teal-600">
                  Day {day}
                </span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>

              <div className="space-y-2.5">
                {dayItems.map((item) => (
                  <div
                    key={item.id}
                    className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3.5 ${
                      item.status === "adjusted" || item.status === "swapped"
                        ? "border-amber-300 bg-amber-50/40 dark:border-amber-800/70 dark:bg-amber-950/20"
                        : "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/50"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-24 shrink-0 font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {item.start_time}–{item.end_time}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase ${CATEGORY_STYLE[item.category]}`}
                          >
                            {item.category}
                          </span>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {item.title}
                          </p>
                          {item.status !== "scheduled" && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_STYLE[item.status]}`}
                            >
                              {item.status}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {item.location}
                          {item.is_outdoor ? " · Outdoor" : " · Indoor / Covered"}
                        </p>
                        {item.notes && (
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                            {item.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {item.estimated_cost_inr > 0 && (
                      <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {formatInr(item.estimated_cost_inr)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
