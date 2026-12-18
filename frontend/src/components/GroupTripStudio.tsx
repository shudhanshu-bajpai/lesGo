"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Award,
  Check,
  Copy,
  Plus,
  Receipt,
  Sparkles,
  ThumbsUp,
  Trash2,
  UserPlus,
  Users,
  Vote,
} from "lucide-react";
import { formatInr, wayloApi } from "@/lib/api";
import type {
  GroupExpense,
  GroupTripState,
  StayPreference,
  TripPlanResponse,
} from "@/types/waylo";

interface GroupTripStudioProps {
  plan: TripPlanResponse;
  onApplyGroupBudget: (budgetInr: number, travelers: number, stay: StayPreference) => void;
  onApplyWinningHotelByName: (hotelName: string) => void;
  onNotify: (msg: string) => void;
}

type GroupSubTab = "voting" | "expenses" | "squad";

export function GroupTripStudio({
  plan,
  onApplyGroupBudget,
  onApplyWinningHotelByName,
  onNotify,
}: GroupTripStudioProps) {
  const [group, setGroup] = useState<GroupTripState | null>(null);
  const [subTab, setSubTab] = useState<GroupSubTab>("voting");
  const [actingMemberId, setActingMemberId] = useState("you");
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Add Member form state
  const [newName, setNewName] = useState("");
  const [newBudget, setNewBudget] = useState(19000);
  const [newStay, setNewStay] = useState<StayPreference>("beachside");
  const [newUpi, setNewUpi] = useState("");

  // Add Expense form state
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState(2400);
  const [expCategory, setExpCategory] = useState<GroupExpense["category"]>("food");
  const [expPaidBy, setExpPaidBy] = useState("you");
  const [expSplitAmong, setExpSplitAmong] = useState<string[]>([]);

  const loadGroup = useCallback(async () => {
    setLoading(true);
    try {
      const res = await wayloApi.getGroupState(plan.trip_id, plan.destination);
      setGroup(res);
      setExpSplitAmong(res.members.map((m) => m.id));
    } catch {
      onNotify("Could not load Group Trip Planner from backend.");
    } finally {
      setLoading(false);
    }
  }, [plan.trip_id, plan.destination, onNotify]);

  useEffect(() => {
    loadGroup();
  }, [loadGroup]);

  async function handleVote(optionId: string) {
    if (!group) return;
    const updated = await wayloApi.castGroupVote(
      plan.trip_id,
      plan.destination,
      actingMemberId,
      optionId
    );
    setGroup(updated);
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const updated = await wayloApi.addGroupMember(plan.trip_id, plan.destination, {
      name: newName.trim(),
      max_budget_inr: newBudget,
      preferred_stay: newStay,
      preferred_vibes: ["Beach", "Cafes"],
      upi_id: newUpi.trim(),
    });
    setGroup(updated);
    setExpSplitAmong(updated.members.map((m) => m.id));
    setNewName("");
    setNewUpi("");
    onNotify(`Added ${newName.trim()} to squad · Group consensus updated!`);
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!expTitle.trim() || expAmount <= 0 || expSplitAmong.length === 0) return;
    const updated = await wayloApi.addGroupExpense(plan.trip_id, plan.destination, {
      title: expTitle.trim(),
      category: expCategory,
      amount_inr: expAmount,
      paid_by_member_id: expPaidBy,
      split_among_member_ids: expSplitAmong,
    });
    setGroup(updated);
    setExpTitle("");
    onNotify(`Logged expense "${expTitle.trim()}" · Settlements simplified!`);
  }

  async function handleDeleteExpense(expenseId: string) {
    const updated = await wayloApi.deleteGroupExpense(plan.trip_id, plan.destination, expenseId);
    setGroup(updated);
    onNotify("Expense removed · Balances recalculated.");
  }

  function handleCopySettlement(key: string, text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    onNotify("Copied UPI settlement details to clipboard");
    window.setTimeout(() => setCopiedKey(null), 2000);
  }

  if (loading && !group) {
    return (
      <div className="h-80 animate-pulse rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900" />
    );
  }

  if (!group) return null;

  const memberNameById = Object.fromEntries(group.members.map((m) => [m.id, m.name]));
  const leadingHotel = group.hotel_polls.find((h) => h.is_leading);

  return (
    <section className="space-y-6">
      {/* Group Consensus Banner */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              <Users className="h-3.5 w-3.5" />
              Group Trip Planner · {group.members.length} Travellers
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Group Voting, Preferences &amp; UPI Expense Splitter
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {group.consensus.summary}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              onApplyGroupBudget(
                group.consensus.recommended_group_budget_inr,
                group.members.length,
                group.consensus.consensus_stay_preference
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-700"
          >
            <Sparkles className="h-4 w-4" />
            Apply Group Sweet Spot ({formatInr(group.consensus.recommended_group_budget_inr)})
          </button>
        </div>

        {/* Sub-Navigation Pills */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-950">
            {(
              [
                { id: "voting", label: "Live Voting", icon: Vote },
                { id: "expenses", label: `Expense Splitter (${group.expenses.length})`, icon: Receipt },
                { id: "squad", label: `Squad Preferences (${group.members.length})`, icon: Users },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Acting As Member Selector */}
          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-slate-400">Voting as:</span>
            <div className="flex flex-wrap gap-1">
              {group.members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActingMemberId(m.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                    actingMemberId === m.id
                      ? "bg-slate-900 text-white dark:bg-teal-600"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  <span
                    style={{ backgroundColor: m.color }}
                    className="h-2 w-2 rounded-full"
                  />
                  {m.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: LIVE VOTING */}
      {subTab === "voting" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Hotel Poll */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Hotel Shortlist Vote
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Vote on which {plan.destination} stay the squad wants to lock in.
                </p>
              </div>
              {leadingHotel && (
                <button
                  type="button"
                  onClick={() => onApplyWinningHotelByName(leadingHotel.title)}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-600 dark:bg-teal-600"
                >
                  Apply Winner
                </button>
              )}
            </div>

            <div className="mt-4 space-y-3">
              {group.hotel_polls.map((opt) => {
                const iVoted = opt.voter_ids.includes(actingMemberId);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleVote(opt.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      opt.is_leading
                        ? "border-teal-500 bg-teal-50/40 dark:border-teal-500/70 dark:bg-teal-950/20"
                        : "border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            {opt.title}
                          </p>
                          {opt.is_leading && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-900 dark:text-teal-200">
                              <Award className="h-3 w-3" />
                              Leading
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {opt.subtitle} · <span className="font-mono font-semibold">{opt.price_label}</span>
                        </p>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                          iVoted
                            ? "bg-teal-600 text-white"
                            : "bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
                        }`}
                      >
                        <ThumbsUp className="h-3 w-3" />
                        {opt.vote_count}
                      </span>
                    </div>

                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        style={{ width: `${opt.vote_percent}%` }}
                        className="h-full rounded-full bg-teal-500 transition-all duration-300"
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        {opt.voter_ids.length > 0
                          ? `Voted: ${opt.voter_ids.map((id) => memberNameById[id] || id).join(", ")}`
                          : "No votes yet — click to vote"}
                      </span>
                      <span className="font-mono">{opt.vote_percent}%</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Activity Poll */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Must-Do Activity Poll
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Prioritize the experiences everyone is most excited about.
            </p>

            <div className="mt-4 space-y-3">
              {group.activity_polls.map((opt) => {
                const iVoted = opt.voter_ids.includes(actingMemberId);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleVote(opt.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      opt.is_leading
                        ? "border-indigo-500 bg-indigo-50/40 dark:border-indigo-500/70 dark:bg-indigo-950/20"
                        : "border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {opt.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {opt.subtitle} · <span className="font-mono font-semibold">{opt.price_label}</span>
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                          iVoted
                            ? "bg-indigo-600 text-white"
                            : "bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
                        }`}
                      >
                        <ThumbsUp className="h-3 w-3" />
                        {opt.vote_count}
                      </span>
                    </div>

                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        style={{ width: `${opt.vote_percent}%` }}
                        className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        {opt.voter_ids.length > 0
                          ? `Voted: ${opt.voter_ids.map((id) => memberNameById[id] || id).join(", ")}`
                          : "No votes yet — click to vote"}
                      </span>
                      <span className="font-mono">{opt.vote_percent}%</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: EXPENSE SPLITTER & UPI SETTLEMENTS */}
      {subTab === "expenses" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Settlements + Balances */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                    Minimum-Transfer UPI Plan
                  </p>
                  <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                    Who Pays Whom ({group.settlements.length} transfer
                    {group.settlements.length === 1 ? "" : "s"})
                  </h3>
                </div>
                <span className="font-mono text-xs font-bold text-slate-500">
                  Total: {formatInr(group.total_logged_spend_inr)}
                </span>
              </div>

              {group.settlements.length === 0 ? (
                <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                  Everyone is completely settled up!
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {group.settlements.map((s) => {
                    const key = `${s.from_member_id}-${s.to_member_id}`;
                    const summaryText = `${s.from_name} pays ${s.to_name} ${formatInr(s.amount_inr)} via UPI (${s.to_upi_id})`;
                    return (
                      <div
                        key={key}
                        className="rounded-2xl border border-teal-200/80 bg-teal-50/40 p-4 dark:border-teal-900/60 dark:bg-teal-950/20"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                            <span>{s.from_name}</span>
                            <ArrowRight className="h-4 w-4 text-teal-600" />
                            <span>{s.to_name}</span>
                          </div>
                          <span className="font-mono text-base font-bold text-teal-700 tabular-nums dark:text-teal-300">
                            {formatInr(s.amount_inr)}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono text-slate-500">{s.to_upi_id}</span>
                          <button
                            type="button"
                            onClick={() => handleCopySettlement(key, summaryText)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"
                          >
                            {copiedKey === key ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-500" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Copy UPI
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Member Net Balances */}
              <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Net Balances
                </p>
                <div className="mt-2.5 space-y-2">
                  {group.balances.map((b) => (
                    <div
                      key={b.member_id}
                      className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950/60"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {b.member_name}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Paid {formatInr(b.paid_inr)} · Share {formatInr(b.share_inr)}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          b.net_balance_inr > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : b.net_balance_inr < 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-slate-400"
                        }`}
                      >
                        {b.net_balance_inr > 0
                          ? `+${formatInr(b.net_balance_inr)}`
                          : formatInr(b.net_balance_inr)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Add Expense + Expense Feed */}
          <div className="space-y-5 lg:col-span-7">
            <form
              onSubmit={handleAddExpense}
              className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Log Shared Trip Expense
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  placeholder="e.g., Candolim Beach Shack Dinner"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 sm:col-span-2 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <input
                  type="number"
                  required
                  min={1}
                  value={expAmount}
                  onChange={(e) => setExpAmount(Number(e.target.value) || 0)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as GroupExpense["category"])}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="food">Food &amp; Cafes</option>
                  <option value="flights">Flights</option>
                  <option value="hotel">Hotel</option>
                  <option value="transport">Cabs &amp; Scooters</option>
                  <option value="activities">Activities</option>
                  <option value="other">Other</option>
                </select>
                <select
                  value={expPaidBy}
                  onChange={(e) => setExpPaidBy(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 sm:col-span-2 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {group.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      Paid by: {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400">Split among:</span>
                  {group.members.map((m) => {
                    const checked = expSplitAmong.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setExpSplitAmong((prev) =>
                            prev.includes(m.id)
                              ? prev.length > 1
                                ? prev.filter((id) => id !== m.id)
                                : prev
                              : [...prev, m.id]
                          )
                        }
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          checked
                            ? "bg-teal-600 text-white"
                            : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                        }`}
                      >
                        {m.name}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-600 dark:bg-teal-600"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Expense
                </button>
              </div>
            </form>

            {/* Expense History */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Logged Trip Expenses
              </h3>
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {group.expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {exp.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Paid by{" "}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {memberNameById[exp.paid_by_member_id] || exp.paid_by_member_id}
                        </strong>{" "}
                        · Split across {exp.split_among_member_ids.length} people · {exp.created_at}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                        {formatInr(exp.amount_inr)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(exp.id)}
                        title="Remove expense"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: SQUAD PREFERENCES */}
      {subTab === "squad" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            {group.members.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center gap-3">
                  <div
                    style={{ backgroundColor: m.color }}
                    className="flex h-11 w-11 items-center justify-center rounded-xl font-mono text-xs font-bold text-white"
                  >
                    {m.initials}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{m.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Prefers <strong className="capitalize">{m.preferred_stay}</strong> stay ·{" "}
                      <span className="font-mono">{m.upi_id}</span>
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-slate-400">Max Personal Budget</p>
                  <p className="font-mono text-base font-bold text-slate-900 tabular-nums dark:text-white">
                    {formatInr(m.max_budget_inr)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddMember}
            className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <UserPlus className="h-4 w-4 text-teal-600" />
              Invite Friend to Squad
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Adding a friend automatically recalculates the safe group budget ceiling.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500">
                  Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Kabir"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500">
                  Max Personal Budget (₹)
                </label>
                <input
                  type="number"
                  required
                  min={2000}
                  step={1000}
                  value={newBudget}
                  onChange={(e) => setNewBudget(Number(e.target.value) || 10000)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500">
                  Preferred Stay Vibe
                </label>
                <select
                  value={newStay}
                  onChange={(e) => setNewStay(e.target.value as StayPreference)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="beachside">Beachside</option>
                  <option value="central">Central</option>
                  <option value="quiet">Quiet</option>
                  <option value="luxury">Luxury</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500">
                  UPI ID (Optional)
                </label>
                <input
                  type="text"
                  placeholder="kabir@okaxis"
                  value={newUpi}
                  onChange={(e) => setNewUpi(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-teal-700"
              >
                Add to Group Trip
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
