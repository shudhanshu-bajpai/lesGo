"use client";

import { useState } from "react";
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

const WEIGHT_FIELDS: Array<{ key: keyof HotelWeights; label: string; hint: string }> = [
  { key: "affordability", label: "Affordability", hint: "Budget fit & nightly value" },
  { key: "location", label: "Location Convenience", hint: "Proximity & stay vibe" },
  { key: "reviews", label: "Guest Reviews", hint: "Rating & review confidence" },
  { key: "amenities", label: "Amenities", hint: "Pool, breakfast, Wi-Fi, 24h desk" },
];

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
  const [hotels, setHotels] = useState<ScoredHotel[]>(initialHotels);
  const [scoring, setScoring] = useState(false);

  async function recompute(nextWeights: HotelWeights) {
    setWeights(nextWeights);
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
      // Keep previous list if backend is temporarily unreachable
    } finally {
      setScoring(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            Weighted Hotel Recommendation Engine
          </p>
          <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            Rank stays by what matters to your trip
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Deterministic multi-criteria scoring (no LLM needed). Drag sliders to re-rank{" "}
            {destination} hotels in real time.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() =>
              recompute({ affordability: 65, location: 15, reviews: 10, amenities: 10 })
            }
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Budget-First
          </button>
          <button
            type="button"
            onClick={() =>
              recompute({ affordability: 29, location: 20, reviews: 22, amenities: 29 })
            }
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Balanced
          </button>
          <button
            type="button"
            onClick={() =>
              recompute({ affordability: 10, location: 20, reviews: 30, amenities: 40 })
            }
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Comfort-First
          </button>
        </div>
      </div>

      {/* Sliders */}
      <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/60">
        {WEIGHT_FIELDS.map(({ key, label, hint }) => (
          <div key={key}>
            <div className="flex items-center justify-between">
              <label
                htmlFor={`weight-${key}`}
                className="text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {label}
              </label>
              <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400">
                {normalized[key]}%
              </span>
            </div>
            <input
              id={`weight-${key}`}
              type="range"
              min={0}
              max={100}
              value={weights[key]}
              onChange={(e) =>
                recompute({
                  ...weights,
                  [key]: Number(e.target.value),
                })
              }
              className="mt-2 w-full accent-teal-600"
            />
            <p className="mt-0.5 text-[11px] text-slate-400">{hint}</p>
          </div>
        ))}
      </div>

      {/* Ranked Cards */}
      <div className={`mt-5 space-y-3 transition-opacity ${scoring ? "opacity-60" : "opacity-100"}`}>
        {hotels.map((item, idx) => {
          const isSelected = item.hotel.id === selectedHotelId;
          return (
            <div
              key={item.hotel.id}
              className={`rounded-xl border p-4 transition ${
                isSelected
                  ? "border-teal-500 bg-teal-50/40 dark:border-teal-500/80 dark:bg-teal-950/20"
                  : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-400">#{idx + 1}</span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {item.hotel.name}
                    </h3>
                    {item.is_best_match && (
                      <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800 dark:bg-teal-900/70 dark:text-teal-200">
                        Best match
                      </span>
                    )}
                    {isSelected && (
                      <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white dark:bg-white dark:text-slate-900">
                        Selected for trip
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {item.hotel.area} · ★ {item.hotel.guest_rating} ({item.hotel.review_count}{" "}
                    reviews) · {item.hotel.free_cancellation_until}
                  </p>
                  <p className="mt-1.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                    {item.match_reason}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {formatInr(item.hotel.price_per_night_inr)}
                      <span className="text-xs font-normal text-slate-400">/night</span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatInr(item.total_stay_cost_inr)} total ({nights}n)
                    </p>
                  </div>

                  <div className="flex h-12 w-14 flex-col items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-teal-600">
                    <span className="font-mono text-base font-bold leading-none">
                      {item.total_score}
                    </span>
                    <span className="mt-0.5 text-[10px] uppercase tracking-wider opacity-80">
                      Score
                    </span>
                  </div>
                </div>
              </div>

              {/* Dimension Breakdown + Select */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  <span className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                    Afford: {item.breakdown.affordability}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                    Loc: {item.breakdown.location}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                    Rev: {item.breakdown.reviews}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                    Amen: {item.breakdown.amenities}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectHotel(item)}
                  disabled={isSelected}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    isSelected
                      ? "cursor-default bg-slate-100 text-slate-400 dark:bg-slate-800"
                      : "bg-slate-900 text-white hover:bg-teal-700 dark:bg-white dark:text-slate-900 dark:hover:bg-teal-300"
                  }`}
                >
                  {isSelected ? "Active Stay" : "Use This Hotel"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
