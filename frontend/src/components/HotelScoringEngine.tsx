"use client";

import { useState } from "react";
import {
  Award,
  Check,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
} from "lucide-react";
import { formatInr, wayloApi } from "@/lib/api";
import type { HotelWeights, ScoredHotel, StayPreference } from "@/types/waylo";

interface HotelScoringEngineProps {
  destination: string;
  nights: number;
  travelers: number;
  targetHotelBudgetInr: number;
  stayPreference: StayPreference;
  initialHotels: ScoredHotel[];
  selectedHotelId: string;
  onSelectHotel: (hotel: ScoredHotel) => void;
}

const WEIGHT_FIELDS: Array<{
  key: keyof HotelWeights;
  label: string;
  hint: string;
  barColor: string;
}> = [
  {
    key: "affordability",
    label: "Affordability",
    hint: "Budget fit & nightly value",
    barColor: "bg-emerald-500",
  },
  {
    key: "location",
    label: "Location Convenience",
    hint: "Distance & stay vibe alignment",
    barColor: "bg-sky-500",
  },
  {
    key: "reviews",
    label: "Guest Reviews",
    hint: "Rating weighted by volume",
    barColor: "bg-amber-500",
  },
  {
    key: "amenities",
    label: "Amenities",
    hint: "Pool, breakfast, Wi-Fi, 24h desk",
    barColor: "bg-violet-500",
  },
];

function ScoreRing({ score, highlighted }: { score: number; highlighted: boolean }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, score)) / 100) * c;
  return (
    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
      <svg viewBox="0 0 54 54" className="h-full w-full -rotate-90">
        <circle
          cx="27"
          cy="27"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          className="text-slate-200 dark:text-slate-800"
        />
        <circle
          cx="27"
          cy="27"
          r={r}
          fill="none"
          stroke={highlighted ? "#0d9488" : "#64748b"}
          strokeWidth="4.5"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-300"
        />
      </svg>
      <span className="absolute font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-white">
        {score.toFixed(1)}
      </span>
    </div>
  );
}

export function HotelScoringEngine({
  destination,
  nights,
  travelers,
  targetHotelBudgetInr,
  stayPreference,
  initialHotels,
  selectedHotelId,
  onSelectHotel,
}: HotelScoringEngineProps) {
  const [weights, setWeights] = useState<HotelWeights>({
    affordability: 29,
    location: 20,
    reviews: 22,
    amenities: 29,
  });
  const [normalized, setNormalized] = useState<HotelWeights>({
    affordability: 29,
    location: 20,
    reviews: 22,
    amenities: 29,
  });
  const [activePreset, setActivePreset] = useState<"budget" | "balanced" | "comfort" | "custom">(
    "balanced"
  );
  const [hotels, setHotels] = useState<ScoredHotel[]>(initialHotels);
  const [scoring, setScoring] = useState(false);

  async function recompute(
    nextWeights: HotelWeights,
    preset: "budget" | "balanced" | "comfort" | "custom" = "custom"
  ) {
    setWeights(nextWeights);
    setActivePreset(preset);
    setScoring(true);
    try {
      const res = await wayloApi.scoreHotels({
        destination,
        nights,
        travelers,
        target_hotel_budget_inr: targetHotelBudgetInr,
        stay_preference: stayPreference,
        weights: nextWeights,
      });
      setNormalized(res.normalized_weights);
      setHotels(res.ranked_hotels);
    } catch {
      // Keep current list on transient network error
    } finally {
      setScoring(false);
    }
  }

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Weighted Hotel Recommendation Engine
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Find the best stay for your entire {destination} trip
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Deterministic multi-criteria ranking—adjust priorities below to re-score hotels
            instantly.
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Sticky Control Panel */}
        <div className="lg:col-span-4">
          <div className="sticky top-20 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Scoring Weights
              </p>
              <span className="rounded-full bg-teal-100 px-2 py-0.5 font-mono text-[10px] font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                100% Normalized
              </span>
            </div>

            {/* Presets */}
            <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-200/60 p-1 dark:bg-slate-900">
              {(
                [
                  {
                    id: "budget",
                    label: "Budget",
                    w: { affordability: 65, location: 15, reviews: 10, amenities: 10 },
                  },
                  {
                    id: "balanced",
                    label: "Balanced",
                    w: { affordability: 29, location: 20, reviews: 22, amenities: 29 },
                  },
                  {
                    id: "comfort",
                    label: "Comfort",
                    w: { affordability: 10, location: 20, reviews: 30, amenities: 40 },
                  },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => recompute(preset.w, preset.id)}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                    activePreset === preset.id
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Sliders */}
            <div className="mt-5 space-y-4">
              {WEIGHT_FIELDS.map(({ key, label, hint }) => (
                <div key={key}>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={`weight-${key}`}
                      className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      {label}
                    </label>
                    <span className="font-mono text-xs font-bold text-teal-600 tabular-nums dark:text-teal-400">
                      {normalized[key]}%
                    </span>
                  </div>
                  <input
                    id={`weight-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    value={weights[key]}
                    style={{
                      background: `linear-gradient(to right, #0d9488 0%, #0d9488 ${weights[key]}%, rgba(148,163,184,0.3) ${weights[key]}%, rgba(148,163,184,0.3) 100%)`,
                    }}
                    onChange={(e) =>
                      recompute({
                        ...weights,
                        [key]: Number(e.target.value),
                      })
                    }
                    className="waylo-slider mt-2 w-full"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">{hint}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-xl border border-slate-200/80 bg-white p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Target stay budget:{" "}
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {formatInr(targetHotelBudgetInr)}
              </span>{" "}
              for {nights} nights · {travelers} traveller{travelers > 1 ? "s" : ""}.
            </div>
          </div>
        </div>

        {/* Right: Ranked Hotel Cards */}
        <div
          className={`space-y-4 transition-opacity duration-200 lg:col-span-8 ${
            scoring ? "opacity-65" : "opacity-100"
          }`}
        >
          {hotels.map((item, idx) => {
            const isSelected = item.hotel.id === selectedHotelId;
            return (
              <div
                key={item.hotel.id}
                className={`group relative overflow-hidden rounded-2xl border p-5 transition-all ${
                  isSelected
                    ? "border-teal-500 bg-teal-50/30 shadow-md shadow-teal-500/5 dark:border-teal-500/70 dark:bg-teal-950/20"
                    : "border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 font-mono text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {idx + 1}
                      </span>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {item.hotel.name}
                      </h3>
                      {item.is_best_match && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-900/70 dark:text-teal-200">
                          <Award className="h-3 w-3" />
                          Best Match
                        </span>
                      )}
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white dark:bg-white dark:text-slate-900">
                          <Check className="h-3 w-3" />
                          Selected
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                        {item.hotel.area}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {item.hotel.guest_rating}
                        <span className="font-normal text-slate-400">
                          ({item.hotel.review_count})
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {item.hotel.free_cancellation_until}
                      </span>
                    </div>

                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      {item.match_reason}
                    </p>
                  </div>

                  {/* Right Price + Score Ring */}
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="font-mono text-base font-bold text-slate-900 tabular-nums dark:text-white">
                        {formatInr(item.hotel.price_per_night_inr)}
                        <span className="text-xs font-normal text-slate-400">/night</span>
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {formatInr(item.total_stay_cost_inr)} total ({nights}n)
                      </p>
                    </div>
                    <ScoreRing score={item.total_score} highlighted={item.is_best_match || isSelected} />
                  </div>
                </div>

                {/* 4-Bar Score Breakdown */}
                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50/80 p-3 sm:grid-cols-4 dark:bg-slate-900/70">
                  {WEIGHT_FIELDS.map(({ key, label, barColor }) => {
                    const val = item.breakdown[key];
                    return (
                      <div key={key}>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="truncate text-slate-500 dark:text-slate-400">
                            {label.split(" ")[0]}
                          </span>
                          <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                            {val}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            style={{ width: `${val}%` }}
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Amenities + Select CTA */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {item.hotel.amenities.map((amenity) => (
                      <span
                        key={amenity}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                      >
                        {amenity}
                      </span>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectHotel(item)}
                    disabled={isSelected}
                    className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                      isSelected
                        ? "cursor-default bg-teal-600/15 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300"
                        : "bg-slate-900 text-white shadow-sm hover:bg-teal-600 dark:bg-white dark:text-slate-900 dark:hover:bg-teal-400"
                    }`}
                  >
                    {isSelected ? "Active Stay in Package" : "Select for Trip"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
