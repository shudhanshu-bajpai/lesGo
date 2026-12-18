"use client";

import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  MapPin,
  Plane,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { formatInr } from "@/lib/api";
import type { TripPlanResponse } from "@/types/waylo";

interface TripHeroBannerProps {
  plan: TripPlanResponse;
  hasAppliedReplan: boolean;
  onOpenReplan: () => void;
  onOpenReview: () => void;
}

const DESTINATION_THEMES: Record<
  string,
  { gradient: string; accent: string; badge: string; code: string }
> = {
  goa: {
    gradient:
      "from-slate-950 via-teal-950 to-cyan-900",
    accent: "from-teal-400/20 via-cyan-400/10 to-amber-400/20",
    badge: "Coastal Escape",
    code: "GOI",
  },
  jaipur: {
    gradient:
      "from-stone-950 via-rose-950 to-amber-950",
    accent: "from-rose-400/20 via-amber-400/15 to-orange-400/20",
    badge: "Royal Heritage",
    code: "JAI",
  },
  manali: {
    gradient:
      "from-slate-950 via-indigo-950 to-sky-950",
    accent: "from-sky-400/20 via-indigo-400/15 to-teal-400/15",
    badge: "Himalayan Valley",
    code: "KUU",
  },
  kerala: {
    gradient:
      "from-slate-950 via-emerald-950 to-teal-950",
    accent: "from-emerald-400/20 via-teal-400/15 to-lime-400/15",
    badge: "Backwaters & Coast",
    code: "COK",
  },
  rishikesh: {
    gradient:
      "from-slate-950 via-cyan-950 to-emerald-950",
    accent: "from-cyan-400/20 via-teal-400/15 to-emerald-400/20",
    badge: "River & Adventure",
    code: "DED",
  },
  udaipur: {
    gradient:
      "from-slate-950 via-purple-950 to-amber-950",
    accent: "from-amber-400/20 via-rose-400/15 to-purple-400/20",
    badge: "City of Lakes",
    code: "UDR",
  },
  pondicherry: {
    gradient:
      "from-slate-950 via-sky-950 to-amber-950",
    accent: "from-amber-300/20 via-sky-400/15 to-teal-400/15",
    badge: "French Quarter Coast",
    code: "PNY",
  },
  coorg: {
    gradient:
      "from-stone-950 via-emerald-950 to-lime-950",
    accent: "from-lime-400/20 via-emerald-400/15 to-amber-400/15",
    badge: "Coffee Highlands",
    code: "MYQ",
  },
};

export function TripHeroBanner({
  plan,
  hasAppliedReplan,
  onOpenReplan,
  onOpenReview,
}: TripHeroBannerProps) {
  const key = plan.destination.toLowerCase();
  const theme = DESTINATION_THEMES[key] ?? DESTINATION_THEMES.goa;
  const originCode = plan.origin.slice(0, 3).toUpperCase();
  const usedPct = Math.min(
    100,
    Math.round((plan.budget.estimated_total_inr / Math.max(1, plan.budget.total_budget_inr)) * 100)
  );
  const selectedHotel =
    plan.recommended_hotels.find((h) => h.hotel.id === plan.selected_hotel_id) ??
    plan.recommended_hotels[0];

  const durationHrs = Math.floor(plan.selected_flight.duration_minutes / 60);
  const durationMins = plan.selected_flight.duration_minutes % 60;

  return (
    <section
      className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${theme.gradient} p-6 text-white shadow-xl sm:p-8`}
    >
      {/* Ambient Mesh Glow */}
      <div
        className={`pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gradient-to-br ${theme.accent} blur-3xl`}
      />
      <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-teal-500/10 blur-3xl" />

      <div className="relative z-10 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
        {/* Left: Route & Trip Meta */}
        <div className="lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-teal-200 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" />
              {theme.badge}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/85 backdrop-blur-sm">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Autopilot Ready
            </span>
            {hasAppliedReplan && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-200">
                <Zap className="h-3.5 w-3.5" />
                Live Replan Active
              </span>
            )}
          </div>

          <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {plan.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-teal-400" />
              {plan.origin} to {plan.destination}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-teal-400" />
              {plan.days} Days · {plan.nights} Nights
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-4 w-4 text-teal-400" />
              {plan.travelers} Traveller{plan.travelers > 1 ? "s" : ""}
            </span>
          </div>

          {/* Mini Boarding Pass Strip */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-teal-300">
                <Plane className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-white">
                  {plan.selected_flight.airline} · {plan.selected_flight.flight_number}
                </p>
                <p className="text-[11px] text-slate-300">
                  {plan.selected_flight.stops === 0 ? "Non-stop" : `${plan.selected_flight.stops} stop`} ·{" "}
                  {durationHrs}h {durationMins}m
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 font-mono text-xs">
              <div>
                <p className="font-bold text-white">{plan.selected_flight.departure_time}</p>
                <p className="text-[10px] text-slate-400">{originCode}</p>
              </div>
              <div className="flex items-center gap-1 text-teal-300/80">
                <span className="h-px w-6 bg-teal-300/40" />
                <ArrowRight className="h-3.5 w-3.5" />
                <span className="h-px w-6 bg-teal-300/40" />
              </div>
              <div className="text-right">
                <p className="font-bold text-white">{plan.selected_flight.arrival_time}</p>
                <p className="text-[10px] text-slate-400">{theme.code}</p>
              </div>
            </div>

            {selectedHotel && (
              <div className="hidden border-l border-white/10 pl-4 sm:block">
                <p className="text-[11px] text-slate-400">Selected Stay</p>
                <p className="max-w-[190px] truncate text-xs font-semibold text-white">
                  {selectedHotel.hotel.name}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Budget Health & Actions */}
        <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Package Estimate
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                plan.budget.remaining_inr >= 0
                  ? "bg-emerald-400/20 text-emerald-200"
                  : "bg-rose-400/20 text-rose-200"
              }`}
            >
              {plan.budget.remaining_inr >= 0
                ? `${formatInr(plan.budget.remaining_inr)} under budget`
                : `${formatInr(Math.abs(plan.budget.remaining_inr))} over budget`}
            </span>
          </div>

          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
              {formatInr(plan.budget.estimated_total_inr)}
            </p>
            <p className="font-mono text-xs text-slate-300 tabular-nums">
              of {formatInr(plan.budget.total_budget_inr)}
            </p>
          </div>

          {/* Progress Track */}
          <div className="mt-3">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                style={{ width: `${usedPct}%` }}
                className={`h-full rounded-full transition-all duration-500 ${
                  plan.budget.remaining_inr < 0
                    ? "bg-rose-400"
                    : usedPct > 92
                      ? "bg-amber-400"
                      : "bg-gradient-to-r from-teal-400 to-emerald-400"
                }`}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-slate-300">
              <span>{usedPct}% budget allocated</span>
              <span>
                {formatInr(Math.round(plan.budget.estimated_total_inr / Math.max(1, plan.travelers)))} /
                person
              </span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenReview}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-teal-50"
            >
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              Review Package
            </button>
            <button
              type="button"
              onClick={onOpenReplan}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              <Zap className="h-4 w-4 text-amber-300" />
              Test Disruption
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
