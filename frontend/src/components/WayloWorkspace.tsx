"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Compass,
  FolderClock,
  LayoutDashboard,
  Plane,
  Radio,
  Scale,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  X,
  Zap,
} from "lucide-react";
import { formatInr, wayloApi } from "@/lib/api";
import { AiConciergeStudio } from "@/components/AiConciergeStudio";
import { BookingSagaStudio } from "@/components/BookingSagaStudio";
import { BudgetBreakdown } from "@/components/BudgetBreakdown";
import { DynamicReplanner } from "@/components/DynamicReplanner";
import { GroupTripStudio } from "@/components/GroupTripStudio";
import { HotelScoringEngine } from "@/components/HotelScoringEngine";
import { ItineraryTimeline } from "@/components/ItineraryTimeline";
import { PriceCompareStudio } from "@/components/PriceCompareStudio";
import { ProviderEngineModal } from "@/components/ProviderEngineModal";
import { SurpriseDiscoveryStudio } from "@/components/SurpriseDiscoveryStudio";
import { TripHeroBanner } from "@/components/TripHeroBanner";
import { TripRadarPanel } from "@/components/TripRadarPanel";
import { WeatherForecastStrip } from "@/components/WeatherForecastStrip";
import type {
  DestinationSummary,
  ReplanSimulationResponse,
  SavedTripSummary,
  ScoredHotel,
  StayPreference,
  TripPlanResponse,
} from "@/types/waylo";

type ActiveTab =
  | "concierge"
  | "overview"
  | "surprise"
  | "group"
  | "prices"
  | "hotels"
  | "itinerary"
  | "radar"
  | "replan"
  | "bookings";

const DEFAULT_FORM = {
  origin: "Lucknow",
  destination: "Goa",
  days: 5,
  travelers: 3,
  budget_inr: 60000,
  stay_preference: "beachside" as StayPreference,
  include_sightseeing: true,
};

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: "overview", label: "Trip Overview", icon: LayoutDashboard },
  { id: "concierge", label: "AI Concierge", icon: Bot },
  { id: "surprise", label: "Surprise Me", icon: Sparkles },
  { id: "group", label: "Group Voting & Split", icon: Users },
  { id: "prices", label: "Price Compare", icon: Scale },
  { id: "hotels", label: "Hotel Match Engine", icon: Building2 },
  { id: "itinerary", label: "Live Itinerary", icon: CalendarClock },
  { id: "radar", label: "Live Squad Radar", icon: Radio },
  { id: "replan", label: "Autopilot Replanner", icon: Zap },
  { id: "bookings", label: "Direct Bookings", icon: Plane },
];

interface WayloWorkspaceProps {
  initialTripId?: string;
}

export function WayloWorkspace({ initialTripId }: WayloWorkspaceProps = {}) {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [savedTrips, setSavedTrips] = useState<SavedTripSummary[]>([]);
  const [plan, setPlan] = useState<TripPlanResponse | null>(null);
  const [originalPlan, setOriginalPlan] = useState<TripPlanResponse | null>(null);
  const [hasAppliedReplan, setHasAppliedReplan] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [editorOpen, setEditorOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 3200);
  }, []);

  const syncUrlToTrip = useCallback((tripId: string) => {
    if (typeof window === "undefined") return;
    const targetPath = `/trips/${tripId}`;
    if (window.location.pathname !== targetPath) {
      window.history.replaceState({}, "", targetPath);
    }
  }, []);

  const refreshSavedTrips = useCallback(async () => {
    try {
      const list = await wayloApi.listTrips(12);
      setSavedTrips(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const hydrateFromPlan = useCallback(
    (
      loadedPlan: TripPlanResponse,
      loadedOriginal: TripPlanResponse,
      replanFlag: boolean
    ) => {
      setPlan(loadedPlan);
      setOriginalPlan(loadedOriginal);
      setHasAppliedReplan(replanFlag);
      setForm({
        origin: loadedPlan.origin,
        destination: loadedPlan.destination,
        days: loadedPlan.days,
        travelers: loadedPlan.travelers,
        budget_inr: loadedPlan.budget.total_budget_inr,
        stay_preference: (loadedPlan.stay_preference as StayPreference) || "beachside",
        include_sightseeing: true,
      });
      syncUrlToTrip(loadedPlan.trip_id);
    },
    [syncUrlToTrip]
  );

  const loadSavedTrip = useCallback(
    async (tripId: string) => {
      setLoading(true);
      setError(null);
      try {
        const detail = await wayloApi.getTrip(tripId);
        hydrateFromPlan(detail.plan, detail.original_plan, detail.has_applied_replan);
        setBackendOnline(true);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : `Trip ${tripId} not found`);
        return false;
      } finally {
        setLoading(false);
      }
    },
    [hydrateFromPlan]
  );

  const generatePlan = useCallback(
    async (input: typeof DEFAULT_FORM) => {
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
        hydrateFromPlan(res, res, false);
        setBackendOnline(true);
        await refreshSavedTrips();
      } catch (err) {
        setBackendOnline(false);
        setError(
          err instanceof Error
            ? err.message
            : "Unable to reach lesGo backend on http://localhost:8000"
        );
      } finally {
        setLoading(false);
      }
    },
    [hydrateFromPlan, refreshSavedTrips]
  );

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      wayloApi
        .listDestinations()
        .then((list) => {
          if (active) {
            setDestinations(list);
            setBackendOnline(true);
          }
        })
        .catch(() => {
          if (active) setBackendOnline(false);
        });

      const trips = await refreshSavedTrips();
      if (!active) return;

      if (initialTripId) {
        const ok = await loadSavedTrip(initialTripId);
        if (!ok && active) {
          await generatePlan(DEFAULT_FORM);
        }
        return;
      }

      if (trips.length > 0) {
        const ok = await loadSavedTrip(trips[0].trip_id);
        if (ok) return;
      }
      await generatePlan(DEFAULT_FORM);
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, [initialTripId, generatePlan, loadSavedTrip, refreshSavedTrips]);

  async function persistPlanUpdate(
    nextPlan: TripPlanResponse,
    nextOriginal: TripPlanResponse | null,
    replanFlag: boolean
  ) {
    try {
      await wayloApi.updateTrip(nextPlan.trip_id, {
        plan: nextPlan,
        original_plan: nextOriginal ?? undefined,
        has_applied_replan: replanFlag,
      });
      await refreshSavedTrips();
    } catch {
      // Keep optimistic UI state if persistence call fails transiently
    }
  }

  async function handleDeleteSavedTrip(tripId: string) {
    try {
      await wayloApi.deleteTrip(tripId);
      const remaining = await refreshSavedTrips();
      showToast("Deleted saved trip");
      if (plan?.trip_id === tripId) {
        if (remaining.length > 0) {
          await loadSavedTrip(remaining[0].trip_id);
        } else {
          await generatePlan(DEFAULT_FORM);
        }
      }
    } catch {
      showToast("Could not delete trip");
    }
  }

  function handleCopyShareLink() {
    if (!plan || typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}/trips/${plan.trip_id}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedLink(true);
    showToast(`Copied shareable link: /trips/${plan.trip_id}`);
    window.setTimeout(() => setCopiedLink(false), 2200);
  }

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
    persistPlanUpdate(updatedPlan, updatedPlan, hasAppliedReplan);
    showToast(`Switched stay to ${scored.hotel.name} · Saved to trip`);
  }

  function handleApplyReplan(result: ReplanSimulationResponse) {
    if (!plan) return;
    const updatedPlan: TripPlanResponse = {
      ...plan,
      itinerary: result.adjusted_itinerary,
      budget: {
        ...plan.budget,
        estimated_total_inr: result.updated_estimated_total_inr,
        remaining_inr: result.updated_remaining_inr,
      },
    };
    setPlan(updatedPlan);
    setHasAppliedReplan(true);
    persistPlanUpdate(updatedPlan, originalPlan, true);
    setActiveTab("itinerary");
    showToast("Disruption adjustments saved to your live itinerary");
  }

  function handleResetItinerary() {
    if (originalPlan) {
      setPlan(originalPlan);
      setHasAppliedReplan(false);
      persistPlanUpdate(originalPlan, originalPlan, false);
      showToast("Restored original trip schedule");
    }
  }

  async function handleAutoReplanRain(affectedDay: number) {
    if (!plan) return;
    try {
      const result = await wayloApi.simulateReplan({
        trip_plan: plan,
        disruption_type: "heavy_rain",
        delay_hours: 2,
        affected_day: affectedDay,
      });
      handleApplyReplan(result);
      showToast(`Live weather auto-replan applied for Day ${affectedDay} rain!`);
    } catch {
      setActiveTab("replan");
      showToast("Opened Autopilot Replanner for rain adjustment");
    }
  }

  const selectedHotel = plan
    ? plan.recommended_hotels.find((h) => h.hotel.id === plan.selected_hotel_id) ??
      plan.recommended_hotels[0]
    : null;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Persistent Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white px-4 py-5 lg:flex dark:border-slate-800 dark:bg-slate-950">
        <div>
          {/* Brand */}
          <div className="flex items-center gap-3 px-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-md shadow-teal-500/20">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  lesGo
                </span>
                <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-700 ring-1 ring-teal-200 dark:bg-teal-950 dark:text-teal-300 dark:ring-teal-800">
                  OS
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Less planning. More travelling.</p>
            </div>
          </div>

          {/* Primary Navigation */}
          <div className="mt-8">
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Trip Workspace
            </p>
            <nav className="mt-2 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? "bg-slate-900 text-white shadow-sm dark:bg-teal-600"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Saved Trips Switcher */}
          {savedTrips.length > 0 && (
            <div className="mt-7">
              <p className="flex items-center gap-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <FolderClock className="h-3 w-3" />
                Saved Trips ({savedTrips.length})
              </p>
              <div className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1">
                {savedTrips.map((item) => {
                  const isCurrent = plan?.trip_id === item.trip_id;
                  return (
                    <div
                      key={item.trip_id}
                      className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-xs transition ${
                        isCurrent
                          ? "bg-teal-50 text-teal-900 ring-1 ring-teal-200 dark:bg-teal-950/50 dark:text-teal-200 dark:ring-teal-800"
                          : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          loadSavedTrip(item.trip_id);
                          setActiveTab("overview");
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate font-semibold">{item.destination}</p>
                        <p className="truncate font-mono text-[10px] opacity-75">
                          {item.days}d · {item.travelers}p · {formatInr(item.estimated_total_inr)}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedTrip(item.trip_id)}
                        title="Delete saved trip"
                        className="rounded-md p-1 text-slate-400 opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Engine Status Footer (Clickable Provider & Cache Inspector) */}
        <button
          type="button"
          onClick={() => setProviderModalOpen(true)}
          className="w-full rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5 text-left transition hover:border-teal-400 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-teal-600"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendOnline === true
                    ? "bg-emerald-500"
                    : backendOnline === false
                      ? "bg-rose-500"
                      : "bg-slate-400"
                }`}
              />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {backendOnline === true
                  ? "FastAPI Engine Live"
                  : backendOnline === false
                    ? "Backend Offline"
                    : "Connecting..."}
              </span>
            </div>
            <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-teal-800 dark:bg-teal-950 dark:text-teal-300">
              Inspect
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            SQLite · TTL Cache · Amadeus/Duffel
          </p>
        </button>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Command Bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            {/* Mobile Brand + Destination Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 lg:hidden">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600 text-white">
                  <Compass className="h-4 w-4" />
                </div>
                <span className="font-bold text-slate-900 dark:text-white">lesGo</span>
              </div>

              {destinations.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                  {destinations.map((dest) => {
                    const active = form.destination.toLowerCase() === dest.name.toLowerCase();
                    return (
                      <button
                        key={dest.code}
                        type="button"
                        onClick={() => {
                          const next = { ...form, destination: dest.name, days: dest.ideal_days };
                          setForm(next);
                          generatePlan(next);
                        }}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          active
                            ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                            : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                        }`}
                      >
                        {dest.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Share + Customize Trip Buttons */}
            <div className="flex items-center gap-2">
              {plan && (
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-400 hover:text-teal-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-600"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      Copied Link
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3.5 w-3.5 text-teal-600" />
                      Share Trip
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setEditorOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  editorOpen
                    ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {editorOpen ? "Close Trip Editor" : "Customize Trip"}
              </button>
            </div>
          </div>

          {/* Collapsible Trip Configuration Drawer */}
          {editorOpen && (
            <div className="border-t border-slate-200/80 bg-slate-50/95 px-4 py-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  generatePlan(form);
                  setEditorOpen(false);
                  showToast(`Rebuilt ${form.destination} trip plan`);
                }}
                className="mx-auto grid max-w-6xl grid-cols-2 gap-3 md:grid-cols-6"
              >
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Origin
                  </label>
                  <input
                    type="text"
                    value={form.origin}
                    onChange={(e) => setForm({ ...form, origin: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
                    onChange={(e) =>
                      setForm({ ...form, budget_inr: Number(e.target.value) || 10000 })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="beachside">Beachside</option>
                    <option value="central">Central</option>
                    <option value="quiet">Quiet</option>
                    <option value="luxury">Luxury</option>
                  </select>
                </div>

                <div className="col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1 md:col-span-6">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={form.include_sightseeing}
                      onChange={(e) =>
                        setForm({ ...form, include_sightseeing: e.target.checked })
                      }
                      className="rounded accent-teal-600"
                    />
                    Include curated local sightseeing &amp; activities
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
                  >
                    {loading ? "Updating Plan..." : "Update Trip Plan"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Mobile Tab Strip */}
          <div className="flex gap-1 overflow-x-auto border-t border-slate-200/70 px-4 py-2 lg:hidden dark:border-slate-800">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    active
                      ? "bg-slate-900 text-white dark:bg-teal-600"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Workspace Canvas */}
        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
              <p className="font-semibold">Could not connect to the lesGo FastAPI backend.</p>
              <p className="mt-1 text-xs opacity-90">{error}</p>
              <p className="mt-2 font-mono text-xs">
                cd backend &amp;&amp; uv run uvicorn app.main:app --reload --port 8000
              </p>
            </div>
          )}

          {loading && !plan && (
            <div className="space-y-6 animate-pulse">
              <div className="h-56 rounded-3xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-80 rounded-3xl bg-slate-200 dark:bg-slate-800" />
            </div>
          )}

          {plan && (
            <>
              <TripHeroBanner
                plan={plan}
                hasAppliedReplan={hasAppliedReplan}
                onOpenReplan={() => setActiveTab("replan")}
                onOpenReview={() => setReviewOpen(true)}
              />

              {activeTab === "concierge" && (
                <AiConciergeStudio
                  activeTripId={plan.trip_id}
                  onPlanCreated={(created) => {
                    hydrateFromPlan(created, created, false);
                    refreshSavedTrips();
                    showToast(`AI Concierge created & saved ${created.title}!`);
                  }}
                  onApplyReplan={handleApplyReplan}
                  onLaunchSurprise={(picked) => {
                    const nextForm = {
                      ...form,
                      origin: picked.origin,
                      destination: picked.destination,
                      days: picked.days,
                      travelers: picked.travelers,
                      budget_inr: picked.budget_inr,
                      stay_preference: picked.stay_preference,
                    };
                    setForm(nextForm);
                    generatePlan(nextForm);
                    setActiveTab("overview");
                    showToast(`Launched ${picked.destination} trip package!`);
                  }}
                  onJumpToTab={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab === "overview" && (
                <div className="space-y-6">
                  <WeatherForecastStrip
                    destination={plan.destination}
                    days={plan.days}
                    onAutoReplanRain={handleAutoReplanRain}
                  />
                  <BudgetBreakdown plan={plan} onOpenReview={() => setReviewOpen(true)} />
                  <HotelScoringEngine
                    key={`${plan.trip_id}-overview`}
                    destination={plan.destination}
                    nights={plan.nights}
                    travelers={plan.travelers}
                    targetHotelBudgetInr={Math.max(
                      4000,
                      Math.round(plan.budget.total_budget_inr * 0.25)
                    )}
                    stayPreference={plan.stay_preference as StayPreference}
                    initialHotels={plan.recommended_hotels}
                    selectedHotelId={plan.selected_hotel_id}
                    onSelectHotel={handleSelectHotel}
                  />
                </div>
              )}

              {activeTab === "surprise" && (
                <SurpriseDiscoveryStudio
                  defaultOrigin={form.origin}
                  onLaunchDestination={(picked) => {
                    const nextForm = {
                      ...form,
                      origin: picked.origin,
                      destination: picked.destination,
                      days: picked.days,
                      travelers: picked.travelers,
                      budget_inr: picked.budget_inr,
                      stay_preference: picked.stay_preference,
                    };
                    setForm(nextForm);
                    generatePlan(nextForm);
                    setActiveTab("overview");
                    showToast(`Launched ${picked.destination} trip package from Surprise Me!`);
                  }}
                />
              )}

              {activeTab === "group" && (
                <GroupTripStudio
                  plan={plan}
                  onApplyGroupBudget={(budgetInr, travelersCount, stayPref) => {
                    const nextForm = {
                      ...form,
                      budget_inr: budgetInr,
                      travelers: travelersCount,
                      stay_preference: stayPref,
                    };
                    setForm(nextForm);
                    generatePlan(nextForm);
                    setActiveTab("overview");
                    showToast(`Applied group sweet-spot budget (${formatInr(budgetInr)}) for ${travelersCount} travellers`);
                  }}
                  onApplyWinningHotelByName={(hotelName) => {
                    const matched = plan.recommended_hotels.find(
                      (h) => h.hotel.name.toLowerCase() === hotelName.toLowerCase()
                    );
                    if (matched) {
                      handleSelectHotel(matched);
                      setActiveTab("overview");
                    } else {
                      showToast(`Winning hotel "${hotelName}" noted for your stay`);
                    }
                  }}
                  onNotify={showToast}
                />
              )}

              {activeTab === "prices" && <PriceCompareStudio plan={plan} />}

              {activeTab === "hotels" && (
                <HotelScoringEngine
                  key={`${plan.trip_id}-hotels`}
                  destination={plan.destination}
                  nights={plan.nights}
                  travelers={plan.travelers}
                  targetHotelBudgetInr={Math.max(
                    4000,
                    Math.round(plan.budget.total_budget_inr * 0.25)
                  )}
                  stayPreference={plan.stay_preference as StayPreference}
                  initialHotels={plan.recommended_hotels}
                  selectedHotelId={plan.selected_hotel_id}
                  onSelectHotel={handleSelectHotel}
                />
              )}

              {activeTab === "itinerary" && (
                <div className="space-y-6">
                  <WeatherForecastStrip
                    destination={plan.destination}
                    days={plan.days}
                    onAutoReplanRain={handleAutoReplanRain}
                  />
                  <ItineraryTimeline items={plan.itinerary} />
                </div>
              )}

              {activeTab === "radar" && <TripRadarPanel plan={plan} onNotify={showToast} />}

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

              {activeTab === "bookings" && (
                <BookingSagaStudio plan={plan} onNotify={showToast} />
              )}
            </>
          )}
        </main>
      </div>

      {/* Review & Approve Package Modal */}
      {reviewOpen && plan && selectedHotel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Pre-Booking Verification
                </span>
                <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
                  {plan.title} — Package Summary
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex justify-between">
                <span className="text-slate-500">Flight ({plan.selected_flight.flight_number})</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {formatInr(plan.selected_flight.total_price_inr)}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Policy: {plan.selected_flight.cancellation_policy}
              </p>

              <div className="border-t border-slate-200 pt-2.5 dark:border-slate-800">
                <div className="flex justify-between">
                  <span className="text-slate-500">Stay ({selectedHotel.hotel.name})</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {formatInr(selectedHotel.total_stay_cost_inr)}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                  Free cancellation until {selectedHotel.hotel.free_cancellation_until}
                </p>
              </div>

              <div className="flex justify-between border-t border-slate-200 pt-3 text-sm font-bold dark:border-slate-800">
                <span className="text-slate-900 dark:text-white">Estimated Package Total</span>
                <span className="font-mono text-teal-600 dark:text-teal-400">
                  {formatInr(plan.budget.estimated_total_inr)}
                </span>
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Phase 1 generates an illustrative, coordinated travel package. Phase 2 connects
              Duffel, Expedia Rapid/Amadeus, Uber Guest Rides, and Razorpay for live checkout.
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setReviewOpen(false);
                  setActiveTab("bookings");
                  showToast("Opened Direct Bookings Saga checkout");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                Proceed to Direct Booking Saga
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Provider & Cache Telemetry Modal */}
      <ProviderEngineModal
        open={providerModalOpen}
        onClose={() => setProviderModalOpen(false)}
        onNotify={showToast}
      />

      {/* Floating Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl dark:bg-teal-600">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-white" />
          {toast}
        </div>
      )}
    </div>
  );
}
