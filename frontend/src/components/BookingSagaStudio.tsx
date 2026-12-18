"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Plane,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { formatInr, wayloApi } from "@/lib/api";
import type {
  BookingSagaRecord,
  BookingSagaStep,
  SagaFailureMode,
  TripPlanResponse,
} from "@/types/waylo";

interface BookingSagaStudioProps {
  plan: TripPlanResponse;
  onNotify: (msg: string) => void;
}

const FAILURE_MODES: Array<{
  id: SagaFailureMode;
  title: string;
  subtitle: string;
  badge: string;
}> = [
  {
    id: "none",
    title: "Happy Path Checkout",
    subtitle: "Flight → Razorpay → Hotel → Uber Transfer all confirm cleanly.",
    badge: "CONFIRMED",
  },
  {
    id: "hotel_sold_out_after_payment",
    title: "Hotel Sold Out After Payment",
    subtitle: "Money deducted, hotel 409 fails → auto-refunds Razorpay & voids Flight PNR.",
    badge: "FULL ROLLBACK",
  },
  {
    id: "transfer_unavailable",
    title: "Cab API Timeout (Soft Failure)",
    subtitle: "Preserves flight & hotel; gracefully falls back to hotel partner sedan.",
    badge: "FALLBACK",
  },
  {
    id: "payment_declined",
    title: "Payment Declined",
    subtitle: "Bank declines capture → releases airline seat hold with ₹0 penalty.",
    badge: "VOID HOLD",
  },
];

function makeIdempotencyKey(tripId: string): string {
  return `chk-${tripId}-${Math.random().toString(36).slice(2, 8)}`;
}

function stepBadge(step: BookingSagaStep): string {
  if (step.phase === "compensation") {
    return "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300";
  }
  if (step.phase === "fallback") {
    return "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300";
  }
  if (step.status === "failed") {
    return "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300";
  }
  return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300";
}

export function BookingSagaStudio({ plan, onNotify }: BookingSagaStudioProps) {
  const [failureMode, setFailureMode] = useState<SagaFailureMode>("none");
  const [idempotencyKey, setIdempotencyKey] = useState(() => makeIdempotencyKey(plan.trip_id));
  const [history, setHistory] = useState<BookingSagaRecord[]>([]);
  const [activeRecord, setActiveRecord] = useState<BookingSagaRecord | null>(null);
  const [running, setRunning] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      const list = await wayloApi.listBookings(plan.trip_id);
      setHistory(list);
      if (list.length > 0) {
        setActiveRecord((prev) => prev ?? list[0]);
      }
    } catch {
      // ignore initial load error
    }
  }, [plan.trip_id]);

  useEffect(() => {
    setIdempotencyKey(makeIdempotencyKey(plan.trip_id));
    setActiveRecord(null);
    loadHistory();
  }, [plan.trip_id, loadHistory]);

  async function runCheckout(useExistingKey: boolean) {
    setRunning(true);
    const keyToUse = useExistingKey ? idempotencyKey : makeIdempotencyKey(plan.trip_id);
    if (!useExistingKey) setIdempotencyKey(keyToUse);
    try {
      const record = await wayloApi.checkoutBooking(plan.trip_id, {
        idempotency_key: keyToUse,
        simulate_failure: failureMode,
      });
      setActiveRecord(record);
      await loadHistory();
      if (record.idempotent_replay) {
        onNotify(`Idempotent replay! Returned existing ${record.booking_id} (₹0 double-charged).`);
      } else if (record.status === "confirmed") {
        onNotify(`Booking ${record.booking_id} confirmed! PNR ${record.flight_pnr}`);
      } else if (record.status === "rolled_back") {
        onNotify(`Saga rolled back cleanly — ₹${record.refunded_inr.toLocaleString("en-IN")} refunded.`);
      } else {
        onNotify(`Partially confirmed with hotel shuttle fallback (${record.transfer_voucher}).`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Checkout saga failed");
    } finally {
      setRunning(false);
    }
  }

  const selectedHotel =
    plan.recommended_hotels.find((h) => h.hotel.id === plan.selected_hotel_id) ??
    plan.recommended_hotels[0];
  const transferCost =
    plan.budget.items.find((i) => i.category === "transport")?.estimated_inr ?? 2400;
  const bookableTotal =
    plan.selected_flight.total_price_inr +
    (selectedHotel?.total_stay_cost_inr ?? 0) +
    transferCost;

  return (
    <section className="space-y-6">
      {/* Control Panel */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Direct Bookings · Distributed Transaction Saga
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Idempotent Checkout &amp; Failure-Recovery Engine
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Coordinates Flight Hold, Razorpay Capture, Hotel Commit, and Airport Transfer with
              automatic reverse-order compensation on partial failures.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-right dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Bookable Package Total
            </p>
            <p className="font-mono text-lg font-bold text-slate-900 tabular-nums dark:text-white">
              {formatInr(bookableTotal)}
            </p>
          </div>
        </div>

        {/* Failure-Mode Selector */}
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {FAILURE_MODES.map((mode) => {
            const active = failureMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setFailureMode(mode.id)}
                className={`rounded-2xl border p-4 text-left transition ${
                  active
                    ? "border-teal-500 bg-teal-50/50 shadow-sm dark:border-teal-500/80 dark:bg-teal-950/30"
                    : "border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/50"
                }`}
              >
                <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-white dark:bg-teal-600">
                  {mode.badge}
                </span>
                <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                  {mode.title}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{mode.subtitle}</p>
              </button>
            );
          })}
        </div>

        {/* Idempotency Key + Execute Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex min-w-[260px] flex-1 items-center gap-2">
            <KeyRound className="h-4 w-4 shrink-0 text-teal-600" />
            <div className="flex-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Idempotency Key (Prevents Double-Charging)
              </label>
              <input
                type="text"
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <button
              type="button"
              onClick={() => setIdempotencyKey(makeIdempotencyKey(plan.trip_id))}
              title="Generate fresh idempotency key"
              className="mt-4 rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={() => runCheckout(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
            >
              <CreditCard className="h-4 w-4" />
              {running ? "Executing Saga..." : "Run Checkout with Key"}
            </button>

            <button
              type="button"
              disabled={running}
              onClick={() => runCheckout(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Plane className="h-4 w-4 text-teal-600" />
              Run Fresh Attempt
            </button>
          </div>
        </div>
      </div>

      {/* Active Saga Execution Timeline */}
      {activeRecord && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase ${
                    activeRecord.status === "confirmed"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                      : activeRecord.status === "partially_confirmed"
                        ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                  }`}
                >
                  {activeRecord.status === "confirmed" ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : activeRecord.status === "partially_confirmed" ? (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  {activeRecord.status.replace("_", " ")}
                </span>

                <span className="font-mono text-xs text-slate-500">
                  {activeRecord.booking_id}
                </span>

                {activeRecord.idempotent_replay && (
                  <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                    Idempotent Replay (No Duplicate Charge)
                  </span>
                )}
              </div>

              <p className="mt-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                {activeRecord.summary}
              </p>
            </div>

            {/* Confirmation Chips */}
            <div className="flex flex-wrap gap-2 font-mono text-[11px]">
              {activeRecord.flight_pnr && (
                <span className="rounded-lg bg-sky-50 px-2.5 py-1 font-semibold text-sky-800 ring-1 ring-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-900">
                  PNR: {activeRecord.flight_pnr}
                </span>
              )}
              {activeRecord.hotel_confirmation && (
                <span className="rounded-lg bg-teal-50 px-2.5 py-1 font-semibold text-teal-800 ring-1 ring-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:ring-teal-900">
                  Hotel: {activeRecord.hotel_confirmation}
                </span>
              )}
              {activeRecord.refund_id && (
                <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300">
                  Refund: {activeRecord.refund_id} ({formatInr(activeRecord.refunded_inr)})
                </span>
              )}
            </div>
          </div>

          {/* Step-by-Step Saga Graph */}
          <div className="mt-6 space-y-3">
            {activeRecord.steps.map((step) => (
              <div
                key={`${activeRecord.booking_id}-${step.step_index}`}
                className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border p-4 ${
                  step.phase === "compensation"
                    ? "border-amber-300/80 bg-amber-50/50 dark:border-amber-800/70 dark:bg-amber-950/20"
                    : step.status === "failed"
                      ? "border-rose-300/80 bg-rose-50/50 dark:border-rose-800/70 dark:bg-rose-950/20"
                      : step.phase === "fallback"
                        ? "border-indigo-300/80 bg-indigo-50/50 dark:border-indigo-800/70 dark:bg-indigo-950/20"
                        : "border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/50"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-xs font-bold text-white dark:bg-slate-700">
                    {step.step_index}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {step.code}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${stepBadge(step)}`}
                      >
                        {step.phase === "compensation" ? "COMPENSATED" : step.status}
                      </span>
                      <span className="text-xs text-slate-400">{step.provider}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      {step.detail}
                    </p>
                  </div>
                </div>

                <div className="text-right font-mono text-xs">
                  {step.external_ref && (
                    <p className="font-bold text-teal-700 dark:text-teal-300">{step.external_ref}</p>
                  )}
                  <p className="text-[11px] text-slate-400">{step.latency_ms}ms</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Persisted Booking History */}
      {history.length > 0 && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-teal-600" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Persisted Saga Audit Log ({history.length})
            </h3>
          </div>
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {history.map((rec) => (
              <button
                key={rec.booking_id}
                type="button"
                onClick={() => setActiveRecord(rec)}
                className="flex w-full flex-wrap items-center justify-between gap-3 py-3 text-left transition hover:bg-slate-50/80 dark:hover:bg-slate-950/40"
              >
                <div className="flex items-center gap-3">
                  {rec.status === "confirmed" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : rec.status === "partially_confirmed" ? (
                    <AlertTriangle className="h-4 w-4 text-indigo-500" />
                  ) : (
                    <XCircle className="h-4 w-4 text-amber-500" />
                  )}
                  <div>
                    <p className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      {rec.booking_id} ·{" "}
                      <span className="font-sans font-semibold capitalize">
                        {rec.status.replace("_", " ")}
                      </span>
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      Key: {rec.idempotency_key}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                  {formatInr(rec.total_payable_inr)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
