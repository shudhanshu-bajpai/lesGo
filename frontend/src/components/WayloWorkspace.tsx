"use client";

import { useCallback, useEffect, useState } from "react";
import { wayloApi } from "@/lib/api";
import { BudgetBreakdown } from "@/components/BudgetBreakdown";
import { DynamicReplanner } from "@/components/DynamicReplanner";
import { HotelScoringEngine } from "@/components/HotelScoringEngine";
import { ItineraryTimeline } from "@/components/ItineraryTimeline";
import type {
  DestinationSummary,
  ReplanSimulationResponse,
  ScoredHotel,
  StayPreference,
  TripPlanResponse,
} from "@/types/waylo";

type ActiveTab = "overview" | "hotels" | "itinerary" | "replan";

const DEFAULT_FORM = {
  origin: "Lucknow",
  destination: "Goa",
  days: 5,
  travelers: 3,
  budget_inr: 60000,
  stay_preference: "beachside" as StayPreference,
  include_sightseeing: true,
};

export function WayloWorkspace() {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [plan, setPlan] = useState<TripPlanResponse | null>(null);
  const [originalPlan, setOriginalPlan] = useState<TripPlanResponse | null>(null);
  const [hasAppliedReplan, setHasAppliedReplan] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);

  const generatePlan = useCallback(async (input: typeof DEFAULT_FORM) => {
    setLoading(true);
    setError(null);
    try {
      const res = await wayloApi.createTripPlan({
        ...input,
        hotel_weights: {
          affordability: 29,
          location: 20,
          reviews: 22,
          amenities: 29,
        },
      });
      setPlan(res);
      setOriginalPlan(res);
      setHasAppliedReplan(false);
      setBackendOnline(true);
    } catch (err) {
      setBackendOnline(false);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to reach Waylo backend on http://localhost:8000"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    wayloApi
      .listDestinations()
      .then((list) => {
        setDestinations(list);
        setBackendOnline(true);
      })
      .catch(() => {
        setBackendOnline(false);
      });
    generatePlan(DEFAULT_FORM);
  }, [generatePlan]);

  function handleSelectHotel(scored: ScoredHotel) {
    if (!plan) return;
    const oldHotelItem = plan.budget.items.find((i) => i.category === "hotel");
    const oldHotelCost = oldHotelItem ? oldHotelItem.estimated_inr : 0;
    const newTotal = plan.budget.estimated_total_inr - oldHotelCost + scored.total_stay_cost_inr;
    const newRemaining = plan.budget.total_budget_inr - newTotal;

    const updatedItems = plan.budget.items.map((item) => {
      const estimated = item.category === "hotel" ? scored.total_stay_cost_inr : item.estimated_inr;
      const subtitle =
        item.category === "hotel"
          ? `${plan.nights} nights · ${scored.hotel.name} (${scored.rooms_needed} room${
              scored.rooms_needed > 1 ? "s" : ""
            })`
          : item.subtitle;
      return {
        ...item,
        subtitle,
        estimated_inr: estimated,
        share_percent: Number(((estimated / Math.max(1, newTotal)) * 100).toFixed(1)),
      };
    });

    const updatedItinerary = plan.itinerary.map((item) => {
      if (item.id === "core-hotel-checkin") {
        return {
          ...item,
          title: `Check-in at ${scored.hotel.name}`,
          location: scored.hotel.area,
          start_time: scored.hotel.check_in_time,
        };
      }
      if (item.id === "core-hotel-checkout") {
        return {
          ...item,
          title: `Check-out from ${scored.hotel.name}`,
          location: scored.hotel.area,
        };
      }
      return item;
    });

    const updatedPlan: TripPlanResponse = {
      ...plan,
      selected_hotel_id: scored.hotel.id,
      budget: {
        ...plan.budget,
        estimated_total_inr: newTotal,
        remaining_inr: newRemaining,
        status:
          newRemaining < 0
            ? "over_budget"
            : newRemaining < plan.budget.total_budget_inr * 0.08
              ? "tight"
              : "under_budget",
        items: updatedItems,
      },
      itinerary: updatedItinerary,
    };

    setPlan(updatedPlan);
    setOriginalPlan(updatedPlan);
  }

  function handleApplyReplan(result: ReplanSimulationResponse) {
    if (!plan) return;
    setPlan({
      ...plan,
      itinerary: result.adjusted_itinerary,
      budget: {
        ...plan.budget,
        estimated_total_inr: result.updated_estimated_total_inr,
        remaining_inr: result.updated_remaining_inr,
      },
    });
    setHasAppliedReplan(true);
    setActiveTab("itinerary");
  }

  function handleResetItinerary() {
    if (originalPlan) {
      setPlan(originalPlan);
      setHasAppliedReplan(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 font-mono text-sm font-bold text-white">
              W
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  Waylo
                </span>
                <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                  Phase 1
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Less planning. More travelling.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                backendOnline === true
                  ? "bg-emerald-500"
                  : backendOnline === false
                    ? "bg-rose-500"
                    : "bg-slate-400"
              }`}
            />
            <span className="text-slate-600 dark:text-slate-300">
              {backendOnline === true
                ? "FastAPI Engine Connected"
                : backendOnline === false
                  ? "Backend Offline"
                  : "Connecting..."}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* Trip Intake Panel */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                You decide where to go. Waylo coordinates the rest.
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure your route, travellers, and total budget to generate an end-to-end trip
                package.
              </p>
            </div>

            {destinations.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-400">Quick picks:</span>
                {destinations.map((dest) => (
                  <button
                    key={dest.code}
                    type="button"
                    onClick={() => {
                      const next = { ...form, destination: dest.name, days: dest.ideal_days };
                      setForm(next);
                      generatePlan(next);
                    }}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                      form.destination.toLowerCase() === dest.name.toLowerCase()
                        ? "bg-teal-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    {dest.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              generatePlan(form);
            }}
            className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-6"
          >
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Origin
              </label>
              <input
                type="text"
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Destination
              </label>
              <input
                type="text"
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Days
              </label>
              <input
                type="number"
                min={2}
                max={14}
                value={form.days}
                onChange={(e) => setForm({ ...form, days: Number(e.target.value) || 2 })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Travellers
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={form.travelers}
                onChange={(e) => setForm({ ...form, travelers: Number(e.target.value) || 1 })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Budget (₹)
              </label>
              <input
                type="number"
                min={5000}
                step={2000}
                value={form.budget_inr}
                onChange={(e) => setForm({ ...form, budget_inr: Number(e.target.value) || 10000 })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Stay Vibe
              </label>
              <select
                value={form.stay_preference}
                onChange={(e) =>
                  setForm({ ...form, stay_preference: e.target.value as StayPreference })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="beachside">Beachside</option>
                <option value="central">Central</option>
                <option value="quiet">Quiet</option>
                <option value="luxury">Luxury</option>
              </select>
            </div>

            <div className="col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1 md:col-span-6">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={form.include_sightseeing}
                  onChange={(e) => setForm({ ...form, include_sightseeing: e.target.checked })}
                  className="rounded accent-teal-600"
                />
                Include curated local sightseeing &amp; activities
              </label>

              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
              >
                {loading ? "Planning..." : "Build Trip Plan"}
              </button>
            </div>
          </form>
        </section>

        {/* Backend Error Banner */}
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <p className="font-semibold">Could not connect to the Waylo FastAPI backend.</p>
            <p className="mt-1 text-xs opacity-90">{error}</p>
            <p className="mt-2 font-mono text-xs">
              Start backend: cd backend &amp;&amp; uv run uvicorn app.main:app --reload --port 8000
            </p>
          </div>
        )}

        {/* Navigation Tabs */}
        {plan && (
          <>
            <nav className="flex flex-wrap gap-2">
              {(
                [
                  { id: "overview", label: "Overview & Budget" },
                  { id: "hotels", label: "Hotel Scoring Engine" },
                  { id: "itinerary", label: `Itinerary (${plan.days} Days)` },
                  { id: "replan", label: "Dynamic Replanning Simulator" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    activeTab === tab.id
                      ? "bg-slate-900 text-white shadow-sm dark:bg-teal-600"
                      : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            {activeTab === "overview" && (
              <div className="space-y-6">
                <BudgetBreakdown plan={plan} />
                <HotelScoringEngine
                  key={`${plan.trip_id}-overview`}
                  destination={plan.destination}
                  nights={plan.nights}
                  travelers={plan.travelers}
                  targetHotelBudgetInr={Math.max(4000, Math.round(plan.budget.total_budget_inr * 0.25))}
                  stayPreference={plan.stay_preference as StayPreference}
                  initialHotels={plan.recommended_hotels}
                  selectedHotelId={plan.selected_hotel_id}
                  onSelectHotel={handleSelectHotel}
                />
              </div>
            )}

            {activeTab === "hotels" && (
              <HotelScoringEngine
                key={`${plan.trip_id}-hotels`}
                destination={plan.destination}
                nights={plan.nights}
                travelers={plan.travelers}
                targetHotelBudgetInr={Math.max(4000, Math.round(plan.budget.total_budget_inr * 0.25))}
                stayPreference={plan.stay_preference as StayPreference}
                initialHotels={plan.recommended_hotels}
                selectedHotelId={plan.selected_hotel_id}
                onSelectHotel={handleSelectHotel}
              />
            )}

            {activeTab === "itinerary" && <ItineraryTimeline items={plan.itinerary} />}

            {activeTab === "replan" && (
              <div className="space-y-6">
                <DynamicReplanner
                  plan={plan}
                  onApplyReplan={handleApplyReplan}
                  onResetItinerary={handleResetItinerary}
                  hasAppliedReplan={hasAppliedReplan}
                />
                <ItineraryTimeline items={plan.itinerary} />
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
