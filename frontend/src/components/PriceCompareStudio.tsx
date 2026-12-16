"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Award,
  Building2,
  Car,
  CheckCircle2,
  ExternalLink,
  Plane,
  Scale,
  Tag,
} from "lucide-react";
import { formatInr, wayloApi } from "@/lib/api";
import type {
  PriceComparisonCategory,
  PriceComparisonResponse,
  TripPlanResponse,
} from "@/types/waylo";

interface PriceCompareStudioProps {
  plan: TripPlanResponse;
}

const CAT_ICON: Record<PriceComparisonCategory["category"], typeof Plane> = {
  flights: Plane,
  hotels: Building2,
  cabs: Car,
};

const PROVIDER_BADGE: Record<string, string> = {
  direct: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300",
  ota: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  metasearch: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  local: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
};

export function PriceCompareStudio({ plan }: PriceCompareStudioProps) {
  const [data, setData] = useState<PriceComparisonResponse | null>(null);
  const [activeCat, setActiveCat] = useState<PriceComparisonCategory["category"]>("flights");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    wayloApi
      .comparePrices({
        origin: plan.origin,
        destination: plan.destination,
        days: plan.days,
        travelers: plan.travelers,
      })
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load cross-site prices");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [plan.origin, plan.destination, plan.days, plan.travelers]);

  if (loading && !data) {
    return (
      <div className="h-72 animate-pulse rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900" />
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
        {error ?? "Could not fetch price comparisons."}
      </div>
    );
  }

  const currentCategory =
    data.categories.find((c) => c.category === activeCat) ?? data.categories[0];

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Scale className="h-3.5 w-3.5" />
            Cross-Site Price Intelligence
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Compare True Final Prices Across Booking Sites
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Exposes hidden convenience fees, taxes, and coupons side-by-side so you always book the
            lowest effective fare.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/40">
          <Tag className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Total Potential Savings
            </p>
            <p className="font-mono text-base font-bold text-emerald-900 tabular-nums dark:text-emerald-100">
              Up to {formatInr(data.total_potential_savings_inr)}
            </p>
          </div>
        </div>
      </div>

      {/* Category Switcher Cards */}
      <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
        {data.categories.map((cat) => {
          const Icon = CAT_ICON[cat.category];
          const isActive = cat.category === activeCat;
          return (
            <button
              key={cat.category}
              type="button"
              onClick={() => setActiveCat(cat.category)}
              className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                isActive
                  ? "border-teal-500 bg-teal-50/50 shadow-sm dark:border-teal-500/80 dark:bg-teal-950/30"
                  : "border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/50"
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    isActive
                      ? "bg-teal-600 text-white"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{cat.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Best: <span className="font-semibold text-teal-700 dark:text-teal-300">{cat.best_provider}</span>
                  </p>
                </div>
              </div>

              <div className="text-right">
                <p className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                  {formatInr(cat.best_price_inr)}
                </p>
                {cat.max_savings_inr > 0 && (
                  <p className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Save {formatInr(cat.max_savings_inr)}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Quotes List */}
      <div className="mt-6 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{currentCategory.subtitle}</span>
          <span>Sorted by lowest true payable price</span>
        </div>

        {currentCategory.quotes.map((quote) => (
          <div
            key={quote.provider}
            className={`rounded-2xl border p-5 transition ${
              quote.is_best_deal
                ? "border-teal-500 bg-teal-50/30 shadow-sm dark:border-teal-500/70 dark:bg-teal-950/20"
                : "border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {quote.provider}
                  </h3>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${PROVIDER_BADGE[quote.provider_type]}`}
                  >
                    {quote.provider_type}
                  </span>
                  {quote.is_best_deal && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      <Award className="h-3 w-3" />
                      Lowest Final Price
                    </span>
                  )}
                  {quote.convenience_fee_inr > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                      <AlertCircle className="h-3 w-3" />
                      +{formatInr(quote.convenience_fee_inr)} fee
                    </span>
                  )}
                </div>

                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {quote.cancellation_summary}
                </p>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {quote.perks.map((perk) => (
                    <span
                      key={perk}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                    >
                      <CheckCircle2 className="h-3 w-3 text-teal-500" />
                      {perk}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="font-mono text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                    {formatInr(quote.final_price_inr)}
                  </p>
                  {quote.savings_vs_highest_inr > 0 ? (
                    <p className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatInr(quote.savings_vs_highest_inr)} cheaper than highest
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400">Highest quote</p>
                  )}
                </div>

                <a
                  href={quote.booking_url}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                    quote.is_best_deal
                      ? "bg-teal-600 text-white shadow-sm hover:bg-teal-700"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  Book
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {/* Fee Transparency Math Row */}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50/90 p-3 font-mono text-xs sm:grid-cols-4 dark:bg-slate-900/70">
              <div>
                <span className="block font-sans text-[10px] uppercase text-slate-400">Base</span>
                <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                  {formatInr(quote.base_price_inr)}
                </span>
              </div>
              <div>
                <span className="block font-sans text-[10px] uppercase text-slate-400">Taxes</span>
                <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                  +{formatInr(quote.taxes_inr)}
                </span>
              </div>
              <div>
                <span className="block font-sans text-[10px] uppercase text-slate-400">
                  Platform Fee
                </span>
                <span
                  className={`font-semibold tabular-nums ${
                    quote.convenience_fee_inr > 0
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {quote.convenience_fee_inr > 0
                    ? `+${formatInr(quote.convenience_fee_inr)}`
                    : "₹0"}
                </span>
              </div>
              <div>
                <span className="block font-sans text-[10px] uppercase text-slate-400">
                  Coupon / Offer
                </span>
                <span className="font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                  {quote.discount_inr > 0 ? `-${formatInr(quote.discount_inr)}` : "₹0"}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
