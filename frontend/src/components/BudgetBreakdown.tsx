"use client";

import { useState } from "react";
import { formatInr } from "@/lib/api";
import type { BudgetLineItem, TripPlanResponse } from "@/types/waylo";

interface BudgetBreakdownProps {
  plan: TripPlanResponse;
}

const CATEGORY_COLORS: Record<BudgetLineItem["category"], string> = {
  flights: "bg-sky-500",
  hotel: "bg-teal-500",
  transport: "bg-amber-500",
  food: "bg-rose-500",
  activities: "bg-violet-500",
};

export function BudgetBreakdown({ plan }: BudgetBreakdownProps) {
  const [actualSpend, setActualSpend] = useState<Record<string, number>>({});
  const [showActuals, setShowActuals] = useState(false);

  const { budget } = plan;
  const totalActual = budget.items.reduce(
    (sum, item) => sum + (actualSpend[item.category] ?? item.estimated_inr),
    0
  );
  const effectiveTotal = showActuals ? totalActual : budget.estimated_total_inr;
  const effectiveRemaining = budget.total_budget_inr - effectiveTotal;

  const badgeTone =
    effectiveRemaining < 0
      ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
      : effectiveRemaining < budget.total_budget_inr * 0.08
        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
        : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            Trip Package & Budget
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {plan.title}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {plan.days} days · {plan.nights} nights · {plan.travelers} traveller
            {plan.travelers > 1 ? "s" : ""} · {plan.origin} ↔ {plan.destination}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowActuals((prev) => !prev)}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {showActuals ? "Hide Actual Spend Tracker" : "Track Estimated vs Actual"}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Your Budget</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
            {formatInr(budget.total_budget_inr)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {showActuals ? "Tracked Total Spend" : "Estimated Trip Cost"}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
            {formatInr(effectiveTotal)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {effectiveRemaining >= 0 ? "Remaining Buffer" : "Over Budget By"}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white">
              {formatInr(Math.abs(effectiveRemaining))}
            </p>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeTone}`}>
              {effectiveRemaining >= 0 ? "On Track" : "Over"}
            </span>
          </div>
        </div>
      </div>

      {/* Stacked Allocation Bar */}
      <div className="mt-5">
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          {budget.items.map((item) => (
            <div
              key={item.category}
              style={{ width: `${Math.max(item.share_percent, 2)}%` }}
              className={`${CATEGORY_COLORS[item.category]} transition-all`}
              title={`${item.label}: ${formatInr(item.estimated_inr)} (${item.share_percent}%)`}
            />
          ))}
        </div>
      </div>

      {/* Line Items */}
      <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
        {budget.items.map((item) => {
          const currentActual = actualSpend[item.category] ?? item.estimated_inr;
          const diff = currentActual - item.estimated_inr;
          return (
            <div
              key={item.category}
              className="flex flex-wrap items-center justify-between gap-3 py-3.5"
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${CATEGORY_COLORS[item.category]}`}
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.label}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.subtitle}</p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                {showActuals && (
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`actual-${item.category}`}
                      className="text-xs text-slate-500 dark:text-slate-400"
                    >
                      Actual ₹
                    </label>
                    <input
                      id={`actual-${item.category}`}
                      type="number"
                      min={0}
                      step={500}
                      value={currentActual}
                      onChange={(e) =>
                        setActualSpend((prev) => ({
                          ...prev,
                          [item.category]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    {diff !== 0 && (
                      <span
                        className={`font-mono text-xs font-medium ${
                          diff > 0 ? "text-rose-600" : "text-emerald-600"
                        }`}
                      >
                        {diff > 0 ? `+${formatInr(diff)}` : formatInr(diff)}
                      </span>
                    )}
                  </div>
                )}

                <div className="text-right">
                  <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                    {formatInr(item.estimated_inr)}
                  </p>
                  <p className="text-xs text-slate-400">{item.share_percent}% of total</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Phase 2 Booking Handoff Banner */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-900/60 dark:bg-teal-950/30">
        <div>
          <p className="text-sm font-semibold text-teal-900 dark:text-teal-200">
            Review &amp; Approve Bookings (Phase 2 Ready)
          </p>
          <p className="text-xs text-teal-700 dark:text-teal-300/80">
            {plan.booking_readiness_note}
          </p>
        </div>
        <span className="rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white">
          Illustrative Plan · {formatInr(effectiveTotal)}
        </span>
      </div>
    </section>
  );
}
