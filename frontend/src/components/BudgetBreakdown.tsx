"use client";

import { useState } from "react";
import {
  Building2,
  Car,
  Compass,
  Plane,
  Receipt,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Utensils,
} from "lucide-react";
import { formatInr } from "@/lib/api";
import type { BudgetLineItem, TripPlanResponse } from "@/types/waylo";

interface BudgetBreakdownProps {
  plan: TripPlanResponse;
  onOpenReview: () => void;
}

const CATEGORY_META: Record<
  BudgetLineItem["category"],
  { stroke: string; dot: string; bg: string; icon: typeof Plane }
> = {
  flights: {
    stroke: "#0284c7",
    dot: "bg-sky-500",
    bg: "bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400",
    icon: Plane,
  },
  hotel: {
    stroke: "#0d9488",
    dot: "bg-teal-500",
    bg: "bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400",
    icon: Building2,
  },
  transport: {
    stroke: "#d97706",
    dot: "bg-amber-500",
    bg: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400",
    icon: Car,
  },
  food: {
    stroke: "#e11d48",
    dot: "bg-rose-500",
    bg: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400",
    icon: Utensils,
  },
  activities: {
    stroke: "#7c3aed",
    dot: "bg-violet-500",
    bg: "bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400",
    icon: Compass,
  },
};

export function BudgetBreakdown({ plan, onOpenReview }: BudgetBreakdownProps) {
  const [actualSpend, setActualSpend] = useState<Record<string, number>>({});
  const [showActuals, setShowActuals] = useState(false);
  const [hoveredCat, setHoveredCat] = useState<BudgetLineItem["category"] | null>(null);

  const { budget } = plan;
  const totalActual = budget.items.reduce(
    (sum, item) => sum + (actualSpend[item.category] ?? item.estimated_inr),
    0
  );
  const effectiveTotal = showActuals ? totalActual : budget.estimated_total_inr;
  const effectiveRemaining = budget.total_budget_inr - effectiveTotal;

  // SVG Donut geometry
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = budget.items.reduce<
    Array<{ item: BudgetLineItem; dash: number; offset: number }>
  >((acc, item) => {
    const prevOffset =
      acc.length > 0 ? acc[acc.length - 1].offset + acc[acc.length - 1].dash : 0;
    const pct = item.estimated_inr / Math.max(1, budget.estimated_total_inr);
    const dash = Math.max(pct * circumference, 4);
    acc.push({ item, dash, offset: prevOffset });
    return acc;
  }, []);

  const activeItem = hoveredCat
    ? budget.items.find((i) => i.category === hoveredCat) ?? null
    : null;

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            Budget Intelligence
          </p>
          <h2 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Cost Breakdown &amp; Spend Tracker
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowActuals((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              showActuals
                ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Receipt className="h-3.5 w-3.5" />
            {showActuals ? "Editing Actuals" : "Compare Actual Spend"}
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Interactive Donut Chart + KPI Summary */}
        <div className="flex flex-col items-center justify-between rounded-2xl border border-slate-200/70 bg-slate-50/70 p-5 lg:col-span-4 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="relative flex h-48 w-48 items-center justify-center">
            <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="16"
                className="text-slate-200 dark:text-slate-800"
              />
              {donutSegments.map(({ item, dash, offset }) => {
                const isDimmed = hoveredCat !== null && hoveredCat !== item.category;
                return (
                  <circle
                    key={item.category}
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke={CATEGORY_META[item.category].stroke}
                    strokeWidth={hoveredCat === item.category ? "20" : "16"}
                    strokeDasharray={`${Math.max(dash - 2, 1)} ${circumference}`}
                    strokeDashoffset={-offset}
                    strokeLinecap="butt"
                    className="cursor-pointer transition-all duration-200"
                    style={{ opacity: isDimmed ? 0.35 : 1 }}
                    onMouseEnter={() => setHoveredCat(item.category)}
                    onMouseLeave={() => setHoveredCat(null)}
                  />
                );
              })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                {activeItem ? activeItem.category : showActuals ? "Actual" : "Estimated"}
              </span>
              <span className="mt-0.5 font-mono text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                {formatInr(activeItem ? activeItem.estimated_inr : effectiveTotal)}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {activeItem
                  ? `${activeItem.share_percent}% of trip`
                  : `${formatInr(Math.round(effectiveTotal / Math.max(1, plan.travelers)))} / person`}
              </span>
            </div>
          </div>

          <div className="mt-4 grid w-full grid-cols-2 gap-2.5 border-t border-slate-200/80 pt-4 dark:border-slate-800">
            <div className="rounded-xl bg-white p-3 dark:bg-slate-900">
              <p className="text-[11px] font-medium text-slate-500">Total Budget</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                {formatInr(budget.total_budget_inr)}
              </p>
            </div>
            <div className="rounded-xl bg-white p-3 dark:bg-slate-900">
              <p className="text-[11px] font-medium text-slate-500">
                {effectiveRemaining >= 0 ? "Remaining" : "Over By"}
              </p>
              <p
                className={`mt-0.5 inline-flex items-center gap-1 font-mono text-sm font-bold tabular-nums ${
                  effectiveRemaining >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {effectiveRemaining >= 0 ? (
                  <TrendingDown className="h-3.5 w-3.5" />
                ) : (
                  <TrendingUp className="h-3.5 w-3.5" />
                )}
                {formatInr(Math.abs(effectiveRemaining))}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Itemized Expense Rows */}
        <div className="flex flex-col justify-between lg:col-span-8">
          <div className="space-y-2.5">
            {budget.items.map((item) => {
              const meta = CATEGORY_META[item.category];
              const Icon = meta.icon;
              const currentActual = actualSpend[item.category] ?? item.estimated_inr;
              const diff = currentActual - item.estimated_inr;
              const isHighlighted = hoveredCat === item.category;

              return (
                <div
                  key={item.category}
                  onMouseEnter={() => setHoveredCat(item.category)}
                  onMouseLeave={() => setHoveredCat(null)}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                    isHighlighted
                      ? "border-teal-300 bg-teal-50/40 dark:border-teal-700 dark:bg-teal-950/20"
                      : "border-slate-200/70 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40"
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.bg}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {item.label}
                        </p>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          {item.share_percent}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{item.subtitle}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    {showActuals && (
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`actual-${item.category}`}
                          className="text-[11px] font-medium text-slate-500"
                        >
                          Actual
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
                          className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        {diff !== 0 && (
                          <span
                            className={`font-mono text-xs font-semibold tabular-nums ${
                              diff > 0 ? "text-rose-600" : "text-emerald-600"
                            }`}
                          >
                            {diff > 0 ? `+${formatInr(diff)}` : formatInr(diff)}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="min-w-[84px] text-right">
                      <p className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                        {formatInr(item.estimated_inr)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Approval Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-50 to-emerald-50/70 p-4 dark:border-teal-900/60 dark:from-teal-950/40 dark:to-emerald-950/30">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-600 dark:text-teal-400" />
              <div>
                <p className="text-sm font-semibold text-teal-950 dark:text-teal-100">
                  Final prices &amp; cancellation terms verified before payment
                </p>
                <p className="text-xs text-teal-700/90 dark:text-teal-300/80">
                  {plan.booking_readiness_note}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenReview}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-700"
            >
              Review &amp; Approve
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
