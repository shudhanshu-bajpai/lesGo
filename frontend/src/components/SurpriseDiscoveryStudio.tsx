"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Compass,
  MapPin,
  Sparkles,
  Wallet,
} from "lucide-react";
import { formatInr, wayloApi } from "@/lib/api";
import type {
  StayPreference,
  SurpriseDestinationMatch,
  SurpriseDiscoveryResponse,
} from "@/types/waylo";

interface SurpriseDiscoveryStudioProps {
  defaultOrigin: string;
  onLaunchDestination: (params: {
    origin: string;
    destination: string;
    days: number;
    travelers: number;
    budget_inr: number;
    stay_preference: StayPreference;
  }) => void;
}

const VIBE_OPTIONS = [
  "Beach",
  "Mountains",
  "Adventure",
  "Heritage",
  "Cafes",
  "Nature",
  "Quiet",
  "Budget",
  "Luxury",
];

const FEASIBILITY_BADGE: Record<
  SurpriseDestinationMatch["feasibility"],
  { label: string; style: string }
> = {
  comfortable: {
    label: "Comfortable Fit",
    style: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  },
  tight: {
    label: "Tight Fit",
    style: "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300",
  },
  stretch: {
    label: "Slight Stretch",
    style: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  },
  over_budget: {
    label: "Over Budget",
    style: "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
  },
};

export function SurpriseDiscoveryStudio({
  defaultOrigin,
  onLaunchDestination,
}: SurpriseDiscoveryStudioProps) {
  const [origin, setOrigin] = useState(defaultOrigin);
  const [budgetInr, setBudgetInr] = useState(20000);
  const [days, setDays] = useState(4);
  const [travelers, setTravelers] = useState(1);
  const [stayPreference, setStayPreference] = useState<StayPreference>("central");
  const [selectedVibes, setSelectedVibes] = useState<string[]>(["Adventure", "Cafes"]);
  const [result, setResult] = useState<SurpriseDiscoveryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runDiscovery = useCallback(
    async (params: {
      origin: string;
      budget_inr: number;
      days: number;
      travelers: number;
      preferred_vibes: string[];
      stay_preference: StayPreference;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const res = await wayloApi.discoverSurprise(params);
        setResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not run Surprise Me discovery");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    runDiscovery({
      origin: defaultOrigin,
      budget_inr: 20000,
      days: 4,
      travelers: 1,
      preferred_vibes: ["Adventure", "Cafes"],
      stay_preference: "central",
    });
  }, [defaultOrigin, runDiscovery]);

  function toggleVibe(vibe: string) {
    setSelectedVibes((prev) =>
      prev.includes(vibe) ? prev.filter((v) => v !== vibe) : [...prev, vibe]
    );
  }

  function applyPreset(preset: {
    budget: number;
    days: number;
    travelers: number;
    vibes: string[];
    stay: StayPreference;
  }) {
    setBudgetInr(preset.budget);
    setDays(preset.days);
    setTravelers(preset.travelers);
    setSelectedVibes(preset.vibes);
    setStayPreference(preset.stay);
    runDiscovery({
      origin,
      budget_inr: preset.budget,
      days: preset.days,
      travelers: preset.travelers,
      preferred_vibes: preset.vibes,
      stay_preference: preset.stay,
    });
  }

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Sparkles className="h-3.5 w-3.5" />
            Surprise Me — Budget-First Discovery
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Don&apos;t know where to go? Enter your budget &amp; days off.
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            lesGo compares full door-to-door packages across 8 destinations and ranks the ones you
            can comfortably afford.
          </p>
        </div>

        {/* Quick Scenario Presets */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() =>
              applyPreset({
                budget: 20000,
                days: 4,
                travelers: 1,
                vibes: ["Adventure", "Budget"],
                stay: "central",
              })
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            Solo ₹20k · 4d
          </button>
          <button
            type="button"
            onClick={() =>
              applyPreset({
                budget: 60000,
                days: 5,
                travelers: 3,
                vibes: ["Beach", "Cafes"],
                stay: "beachside",
              })
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            3 Friends ₹60k · 5d
          </button>
          <button
            type="button"
            onClick={() =>
              applyPreset({
                budget: 45000,
                days: 4,
                travelers: 2,
                vibes: ["Heritage", "Luxury"],
                stay: "luxury",
              })
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            Couple ₹45k · 4d
          </button>
        </div>
      </div>

      {/* Discovery Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runDiscovery({
            origin,
            budget_inr: budgetInr,
            days,
            travelers,
            preferred_vibes: selectedVibes,
            stay_preference: stayPreference,
          });
        }}
        className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60"
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-500">
              Departing From
            </label>
            <input
              type="text"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-500">
              Total Budget (₹)
            </label>
            <input
              type="number"
              min={5000}
              step={2000}
              value={budgetInr}
              onChange={(e) => setBudgetInr(Number(e.target.value) || 10000)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-500">
              Days Off
            </label>
            <input
              type="number"
              min={2}
              max={14}
              value={days}
              onChange={(e) => setDays(Number(e.target.value) || 3)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-500">
              Travellers
            </label>
            <input
              type="number"
              min={1}
              max={12}
              value={travelers}
              onChange={(e) => setTravelers(Number(e.target.value) || 1)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-500">
              Stay Vibe
            </label>
            <select
              value={stayPreference}
              onChange={(e) => setStayPreference(e.target.value as StayPreference)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="central">Central</option>
              <option value="beachside">Beachside</option>
              <option value="quiet">Quiet</option>
              <option value="luxury">Luxury</option>
            </select>
          </div>
        </div>

        {/* Vibe Chips + Submit */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold uppercase text-slate-400">Vibes:</span>
            {VIBE_OPTIONS.map((vibe) => {
              const active = selectedVibes.includes(vibe);
              return (
                <button
                  key={vibe}
                  type="button"
                  onClick={() => toggleVibe(vibe)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? "bg-teal-600 text-white shadow-xs"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-teal-400 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
                  }`}
                >
                  {vibe}
                </button>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
          >
            <Compass className="h-4 w-4" />
            {loading ? "Comparing 8 Destinations..." : "Find Best Trips"}
          </button>
        </div>
      </form>

      {error && (
        <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </p>
      )}

      {/* Results Grid */}
      {result && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
              <Wallet className="h-4 w-4 text-teal-600" />
              {result.affordable_count} of {result.matches.length} destinations fit within{" "}
              <span className="font-mono">{formatInr(result.budget_inr)}</span>
            </span>
            <span>Sorted by budget feasibility &amp; vibe match</span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {result.matches.map((match, idx) => {
              const badge = FEASIBILITY_BADGE[match.feasibility];
              const isTopPick = idx === 0 && match.feasibility !== "over_budget";
              return (
                <div
                  key={match.destination.code}
                  className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                    isTopPick
                      ? "border-teal-500 bg-teal-50/30 shadow-sm dark:border-teal-500/80 dark:bg-teal-950/20"
                      : "border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                            {match.destination.name}
                          </h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.style}`}
                          >
                            {badge.label}
                          </span>
                          {isTopPick && (
                            <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase text-white dark:bg-teal-500 dark:text-slate-950">
                              #1 Pick
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                          <MapPin className="h-3 w-3 text-teal-600" />
                          {match.destination.region} · {match.destination.tagline}
                        </p>
                      </div>

                      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-teal-600">
                        <span className="font-mono text-sm font-bold leading-none">
                          {match.fit_score}
                        </span>
                        <span className="mt-0.5 text-[9px] uppercase opacity-75">Fit</span>
                      </div>
                    </div>

                    {/* Total & Buffer */}
                    <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-slate-50/90 px-3.5 py-2.5 dark:bg-slate-900/70">
                      <div>
                        <span className="text-[11px] text-slate-400">Est. Package Total</span>
                        <p className="font-mono text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                          {formatInr(match.estimated_total_inr)}
                          <span className="ml-1.5 text-xs font-normal text-slate-400">
                            ({formatInr(match.per_person_inr)}/person)
                          </span>
                        </p>
                      </div>
                      <p
                        className={`font-mono text-xs font-bold tabular-nums ${
                          match.remaining_inr >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {match.remaining_inr >= 0
                          ? `${formatInr(match.remaining_inr)} left`
                          : `${formatInr(Math.abs(match.remaining_inr))} over`}
                      </p>
                    </div>

                    {/* Mini Breakdown */}
                    <div className="mt-3 grid grid-cols-5 gap-1.5 text-center font-mono text-[11px]">
                      {[
                        { label: "Flights", val: match.flights_inr },
                        { label: "Stay", val: match.hotel_inr },
                        { label: "Cabs", val: match.transport_inr },
                        { label: "Food", val: match.food_inr },
                        { label: "Fun", val: match.activities_inr },
                      ].map((part) => (
                        <div
                          key={part.label}
                          className="rounded-lg bg-slate-50 px-1.5 py-1.5 dark:bg-slate-900"
                        >
                          <span className="block font-sans text-[10px] text-slate-400">
                            {part.label}
                          </span>
                          <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                            {formatInr(part.val)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Highlights */}
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                      <strong className="text-slate-700 dark:text-slate-200">Stay:</strong>{" "}
                      {match.top_hotel_name} ({formatInr(match.top_hotel_nightly_inr)}/n)
                    </p>
                    {match.highlights.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {match.destination.vibe_tags.map((tag) => (
                          <span
                            key={tag}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              match.matched_vibes.includes(tag)
                                ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                            }`}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onLaunchDestination({
                        origin: result.origin,
                        destination: match.destination.name,
                        days: result.days,
                        travelers: result.travelers,
                        budget_inr: result.budget_inr,
                        stay_preference: match.recommended_stay_preference,
                      })
                    }
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-teal-600 dark:bg-teal-600 dark:hover:bg-teal-500"
                  >
                    Launch Full {match.destination.name} Trip Plan
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
