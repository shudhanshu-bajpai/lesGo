"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Car,
  CheckCircle2,
  CloudRain,
  PlaneLanding,
  RotateCcw,
  Zap,
} from "lucide-react";
import { formatInr, wayloApi } from "@/lib/api";
import type {
  DisruptionType,
  ReplanSimulationResponse,
  TripPlanResponse,
} from "@/types/waylo";

interface DynamicReplannerProps {
  plan: TripPlanResponse;
  onApplyReplan: (result: ReplanSimulationResponse) => void;
  onResetItinerary: () => void;
  hasAppliedReplan: boolean;
}

const SCENARIOS: Array<{
  id: DisruptionType;
  title: string;
  subtitle: string;
  icon: typeof PlaneLanding;
}> = [
  {
    id: "flight_delay",
    title: "Outbound Flight Delay",
    subtitle: "Cascades to airport cab, hotel late check-in & Day 1 sunset",
    icon: PlaneLanding,
  },
  {
    id: "heavy_rain",
    title: "Heavy Rain Forecast",
    subtitle: "Swaps outdoor water sports & sightseeing for indoor backups",
    icon: CloudRain,
  },
  {
    id: "cab_unavailable",
    title: "Airport Cab Surge",
    subtitle: "Switches to fixed-rate hotel partner sedan automatically",
    icon: Car,
  },
];

export function DynamicReplanner({
  plan,
  onApplyReplan,
  onResetItinerary,
  hasAppliedReplan,
}: DynamicReplannerProps) {
  const [disruptionType, setDisruptionType] = useState<DisruptionType>("flight_delay");
  const [delayHours, setDelayHours] = useState(3);
  const [affectedDay, setAffectedDay] = useState(2);
  const [loading, setLoading] = useState(false);
  const [simulation, setSimulation] = useState<ReplanSimulationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runSimulation() {
    setLoading(true);
    setError(null);
    try {
      const res = await wayloApi.simulateReplan({
        trip_plan: plan,
        disruption_type: disruptionType,
        delay_hours: delayHours,
        affected_day: affectedDay,
      });
      setSimulation(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run replanning simulation");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <Zap className="h-3.5 w-3.5" />
            Autopilot Disruption Control
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Dynamic Trip Replanning Simulator
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Trigger a real-world disruption to preview how lesGo coordinates every downstream
            booking.
          </p>
        </div>

        {hasAppliedReplan && (
          <button
            type="button"
            onClick={() => {
              setSimulation(null);
              onResetItinerary();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Original Plan
          </button>
        )}
      </div>

      {/* Scenario Selector Cards */}
      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        {SCENARIOS.map((scenario) => {
          const Icon = scenario.icon;
          const active = disruptionType === scenario.id;
          return (
            <button
              key={scenario.id}
              type="button"
              onClick={() => setDisruptionType(scenario.id)}
              className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                active
                  ? "border-amber-500 bg-amber-50/70 shadow-sm dark:border-amber-500/80 dark:bg-amber-950/30"
                  : "border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/50"
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  active
                    ? "bg-amber-500 text-white"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
                }`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{scenario.title}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {scenario.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Parameter Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
        {disruptionType === "flight_delay" && (
          <div className="min-w-[240px] flex-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Simulated Flight Delay ({plan.selected_flight.flight_number})
              </label>
              <span className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-xs font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                +{delayHours} hour{delayHours > 1 ? "s" : ""}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={6}
              value={delayHours}
              style={{
                background: `linear-gradient(to right, #d97706 0%, #d97706 ${((delayHours - 1) / 5) * 100}%, rgba(148,163,184,0.3) ${((delayHours - 1) / 5) * 100}%, rgba(148,163,184,0.3) 100%)`,
              }}
              onChange={(e) => setDelayHours(Number(e.target.value))}
              className="waylo-slider waylo-slider-amber mt-2.5 w-full"
            />
          </div>
        )}

        {disruptionType === "heavy_rain" && (
          <div className="flex items-center gap-3">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Affected Day
            </label>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: plan.days }, (_, idx) => idx + 1).map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setAffectedDay(day)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    affectedDay === day
                      ? "bg-amber-600 text-white"
                      : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
                  }`}
                >
                  Day {day}
                </button>
              ))}
            </div>
          </div>
        )}

        {disruptionType === "cab_unavailable" && (
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Simulates Day 1 airport arrival cab surge and switches to a guaranteed fixed-rate hotel
            partner sedan.
          </p>
        )}

        <button
          type="button"
          onClick={runSimulation}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-50"
        >
          <Zap className="h-4 w-4" />
          {loading ? "Calculating Cascade..." : "Run Replan Simulation"}
        </button>
      </div>

      {error && (
        <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </p>
      )}

      {/* Simulation Results */}
      {simulation && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 to-orange-50/70 p-4 dark:border-amber-800/70 dark:from-amber-950/40 dark:to-orange-950/30">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900 dark:bg-amber-900/70 dark:text-amber-200">
                    {simulation.impact_level} impact
                  </span>
                  <span className="text-xs font-medium text-amber-900/80 dark:text-amber-200/80">
                    {simulation.actions.length} coordinated adjustment
                    {simulation.actions.length > 1 ? "s" : ""} ready
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-amber-950 dark:text-amber-100">
                  {simulation.disruption_summary}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onApplyReplan(simulation)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-600 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              <CheckCircle2 className="h-4 w-4" />
              Apply to Live Itinerary
            </button>
          </div>

          {/* Cascading Action Cards */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {simulation.actions.map((action, idx) => (
              <div
                key={action.id}
                className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 font-mono text-[10px] font-bold text-white dark:bg-slate-700">
                      {idx + 1}
                    </span>
                    <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {action.component}
                    </span>
                  </div>
                  {action.cost_delta_inr !== 0 ? (
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        action.cost_delta_inr > 0 ? "text-rose-600" : "text-emerald-600"
                      }`}
                    >
                      {action.cost_delta_inr > 0
                        ? `+${formatInr(action.cost_delta_inr)}`
                        : formatInr(action.cost_delta_inr)}
                    </span>
                  ) : (
                    <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      ₹0 impact
                    </span>
                  )}
                </div>

                <p className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                  {action.title}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl bg-white p-2.5 text-xs dark:bg-slate-900">
                  <span className="text-slate-400 line-through">{action.before}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                  <span className="font-semibold text-teal-700 dark:text-teal-300">
                    {action.after}
                  </span>
                </div>

                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Autopilot:
                  </span>{" "}
                  {action.auto_action}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
