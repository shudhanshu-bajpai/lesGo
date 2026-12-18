"use client";

import { useState } from "react";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { formatInr, wayloApi } from "@/lib/api";
import type {
  ConciergeChatResponse,
  ReplanSimulationResponse,
  StayPreference,
  TripPlanResponse,
} from "@/types/waylo";

interface AiConciergeStudioProps {
  activeTripId: string | null;
  onPlanCreated: (plan: TripPlanResponse) => void;
  onApplyReplan: (res: ReplanSimulationResponse) => void;
  onLaunchSurprise: (params: {
    origin: string;
    destination: string;
    days: number;
    travelers: number;
    budget_inr: number;
    stay_preference: StayPreference;
  }) => void;
  onJumpToTab: (
    tab: "overview" | "surprise" | "group" | "prices" | "hotels" | "itinerary" | "radar" | "replan" | "bookings"
  ) => void;
}

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  response?: ConciergeChatResponse;
}

const STARTER_PROMPTS = [
  "Mujhe Lucknow se Goa jaana hai, 5 din ke liye. Hum 3 friends hain, total budget ₹60,000 hai. Beach ke paas hotel chahiye.",
  "Mere paas ₹20,000 hain aur 4 din ki chhutti hai. Koi achhi trip plan karo.",
  "Flight 3 ghante delay ho gayi, schedule adjust karo",
  "Compare flight and hotel prices across MakeMyTrip, Agoda & Direct",
  "Check live weather for Goa",
  "Book this trip now",
];

export function AiConciergeStudio({
  activeTripId,
  onPlanCreated,
  onApplyReplan,
  onLaunchSurprise,
  onJumpToTab,
}: AiConciergeStudioProps) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Namaste! I'm lesGo AI Travel Concierge. Tell me your trip requirements in English or Hinglish — I'll call the live planner, budget discovery, weather, price comparison, or replanning tools and prepare user-approved actions.",
    },
  ]);

  async function sendMessage(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    setTurns((prev) => [...prev, userTurn]);
    setInput("");
    setSending(true);

    try {
      const res = await wayloApi.conciergeChat(trimmed, activeTripId);
      if (res.created_plan) {
        onPlanCreated(res.created_plan);
      }
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.reply,
          response: res,
        },
      ]);
    } catch (err) {
      setTurns((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          text:
            err instanceof Error
              ? `Could not reach Concierge API: ${err.message}`
              : "Could not reach Concierge API.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Bot className="h-3.5 w-3.5" />
            Phase 4 · AI Travel Concierge
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Natural-Language &amp; Hinglish Tool-Calling Agent
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Describe your trip naturally — lesGo extracts constraints, invokes verified backend
            tools, and always requires your approval before payment.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800">
          <Sparkles className="h-3.5 w-3.5" />
          English + Hinglish Ready
        </span>
      </div>

      {/* Starter Prompt Chips */}
      <div className="mt-5 flex flex-wrap gap-2">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sending}
            onClick={() => sendMessage(prompt)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:border-teal-400 hover:bg-teal-50/50 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:border-teal-600"
          >
            &ldquo;{prompt}&rdquo;
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      <div className="mt-5 max-h-[520px] space-y-4 overflow-y-auto rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
        {turns.map((turn) => (
          <div
            key={turn.id}
            className={`flex ${turn.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-2xl rounded-2xl p-4 text-sm ${
                turn.role === "user"
                  ? "bg-slate-900 text-white dark:bg-teal-600"
                  : "border border-slate-200/80 bg-white text-slate-800 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              {/* Tool Call Traces */}
              {turn.response && turn.response.tool_calls.length > 0 && (
                <div className="mb-3 space-y-1.5">
                  {turn.response.tool_calls.map((tc, idx) => (
                    <div
                      key={`${turn.id}-tc-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100 px-3 py-1.5 font-mono text-[11px] dark:bg-slate-950"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold text-teal-700 dark:text-teal-300">
                        <Wrench className="h-3 w-3" />
                        {tc.tool_name}
                      </span>
                      <span className="text-slate-500">
                        {tc.status === "requires_approval" ? "APPROVAL REQUIRED" : `${tc.latency_ms}ms`}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <p className="whitespace-pre-line leading-relaxed">{turn.text}</p>

              {/* Inline Created Trip Card */}
              {turn.response?.created_plan && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/60 p-3 dark:border-teal-900/60 dark:bg-teal-950/30">
                  <div className="text-xs">
                    <p className="font-bold text-teal-950 dark:text-teal-100">
                      {turn.response.created_plan.title} ({turn.response.created_plan.days}d ·{" "}
                      {turn.response.created_plan.travelers}p)
                    </p>
                    <p className="font-mono text-teal-800 dark:text-teal-300">
                      Est. {formatInr(turn.response.created_plan.budget.estimated_total_inr)} /{" "}
                      {formatInr(turn.response.created_plan.budget.total_budget_inr)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onJumpToTab("overview")}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    Open Overview
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Inline Surprise Me Top 3 */}
              {turn.response?.surprise_result && (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {turn.response.surprise_result.matches.slice(0, 3).map((m) => (
                    <button
                      key={m.destination.code}
                      type="button"
                      onClick={() =>
                        onLaunchSurprise({
                          origin: turn.response!.surprise_result!.origin,
                          destination: m.destination.name,
                          days: turn.response!.surprise_result!.days,
                          travelers: turn.response!.surprise_result!.travelers,
                          budget_inr: turn.response!.surprise_result!.budget_inr,
                          stay_preference: m.recommended_stay_preference,
                        })
                      }
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-teal-500 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {m.destination.name}
                      </p>
                      <p className="mt-0.5 font-mono text-xs font-bold text-teal-600 dark:text-teal-400">
                        {formatInr(m.estimated_total_inr)}
                      </p>
                      <p className="mt-0.5 text-[10px] capitalize text-slate-400">
                        {m.feasibility.replace("_", " ")} · Click to launch
                      </p>
                    </button>
                  ))}
                </div>
              )}

              {/* Inline Replan Apply Button */}
              {turn.response?.replan_result && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
                  <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {turn.response.replan_result.actions.length} cascading updates ready
                  </span>
                  <button
                    type="button"
                    onClick={() => onApplyReplan(turn.response!.replan_result!)}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Apply to Live Itinerary
                  </button>
                </div>
              )}

              {/* Booking Approval CTA */}
              {turn.response?.requires_user_approval && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => onJumpToTab("bookings")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Open Direct Bookings Saga to Approve
                  </button>
                </div>
              )}

              {/* Follow-up Quick Prompts */}
              {turn.response && turn.response.quick_prompts.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  {turn.response.quick_prompts.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      disabled={sending}
                      onClick={() => sendMessage(qp)}
                      className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-teal-100 hover:text-teal-800 dark:bg-slate-800 dark:text-slate-300"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Chat Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="mt-4 flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask in English or Hinglish... e.g., 'Delhi se Manali 4 din, 2 friends, ₹35,000'"
          className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {sending ? "Thinking..." : "Send"}
        </button>
      </form>
    </section>
  );
}
