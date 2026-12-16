"use client";

import { useState } from "react";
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
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Dynamic Trip Replanning Simulator
          </p>
          <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            Test how Waylo handles real-world disruptions
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Simulate a flight delay, heavy rain, or cab surge to see cascading adjustments across
            airport transfers, hotel check-in, and sightseeing.
          </p>
        </div>

        {hasAppliedReplan && (
          <button
            type="button"
            onClick={() => {
              setSimulation(null);
              onResetItinerary();
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Reset to Original Plan
          </button>
        )}
      </div>

      {/* Controls */}
      <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-3 dark:border-slate-800 dark:bg-slate-950/60">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Disruption Scenario
          </label>
          <select
            value={disruptionType}
            onChange={(e) => setDisruptionType(e.target.value as DisruptionType)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="flight_delay">Outbound Flight Delay</option>
            <option value="heavy_rain">Heavy Rain Forecast</option>
            <option value="cab_unavailable">Airport Cab Surge / Unavailable</option>
          </select>
        </div>

        {disruptionType === "flight_delay" && (
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Delay Duration
              </label>
              <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                +{delayHours} hours
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={6}
              value={delayHours}
              onChange={(e) => setDelayHours(Number(e.target.value))}
              className="mt-3 w-full accent-amber-600"
            />
          </div>
        )}

        {disruptionType === "heavy_rain" && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Affected Trip Day
            </label>
            <select
              value={affectedDay}
              onChange={(e) => setAffectedDay(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {Array.from({ length: plan.days }, (_, idx) => idx + 1).map((day) => (
                <option key={day} value={day}>
                  Day {day}
                </option>
              ))}
            </select>
          </div>
        )}

        {disruptionType === "cab_unavailable" && (
          <div className="flex items-center text-xs text-slate-500 dark:text-slate-400">
            Simulates Day 1 airport cab surge and auto-switches to a fixed-rate hotel partner sedan.
          </div>
        )}

        <div className="flex items-end">
          <button
            type="button"
            onClick={runSimulation}
            disabled={loading}
            className="w-full rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:opacity-50"
          >
            {loading ? "Simulating..." : "Simulate Disruption"}
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </p>
      )}

      {/* Simulation Output */}
      {simulation && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                Impact Level: {simulation.impact_level}
              </p>
              <p className="mt-1 text-sm font-medium text-amber-950 dark:text-amber-100">
                {simulation.disruption_summary}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onApplyReplan(simulation)}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              Apply Adjustments to Trip
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {simulation.actions.map((action) => (
              <div
                key={action.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {action.component}
                  </span>
                  {action.cost_delta_inr !== 0 && (
                    <span
                      className={`font-mono text-xs font-semibold ${
                        action.cost_delta_inr > 0 ? "text-rose-600" : "text-emerald-600"
                      }`}
                    >
                      {action.cost_delta_inr > 0
                        ? `+${formatInr(action.cost_delta_inr)}`
                        : formatInr(action.cost_delta_inr)}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                  {action.title}
                </p>
                <div className="mt-2 space-y-1 text-xs">
                  <p className="text-slate-500 line-through dark:text-slate-400">{action.before}</p>
                  <p className="font-semibold text-teal-700 dark:text-teal-300">→ {action.after}</p>
                </div>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                  Autopilot action: {action.auto_action}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
