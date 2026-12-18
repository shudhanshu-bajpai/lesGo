from __future__ import annotations

import uuid
from collections import Counter
from datetime import datetime, timezone
from urllib.parse import urlencode

from app.adapters.base import TravelProviderAdapter
from app.db.repository import trip_repository
from app.domain.schemas import (
    GroupConsensus,
    GroupExpense,
    GroupExpenseCreateRequest,
    GroupMember,
    GroupMemberCreateRequest,
    GroupTripState,
    MemberBalance,
    PollOption,
    SettlementTransfer,
)

MEMBER_PALETTE = ("#0d9488", "#0284c7", "#7c3aed", "#d97706", "#e11d48", "#059669")


def _now_label() -> str:
    return datetime.now(timezone.utc).strftime("%d %b, %H:%M UTC")


def compute_consensus(members: list[GroupMember]) -> GroupConsensus:
    if not members:
        return GroupConsensus(
            safe_per_person_budget_inr=20000,
            recommended_group_budget_inr=20000,
            consensus_stay_preference="central",
            shared_vibes=[],
            summary="Add squad members to compute group budget and vibe consensus.",
        )

    safe_per_person = min(m.max_budget_inr for m in members)
    group_budget = safe_per_person * len(members)
    stay_counts = Counter(m.preferred_stay for m in members)
    consensus_stay = stay_counts.most_common(1)[0][0]

    vibe_counts = Counter(
        v.strip() for m in members for v in m.preferred_vibes if v.strip()
    )
    shared_vibes = [v for v, _ in vibe_counts.most_common(4)]

    lowest_member = min(members, key=lambda m: m.max_budget_inr)
    summary = (
        f"Keeping per-person spend ≤ ₹{safe_per_person:,} (comfortable for {lowest_member.name}) "
        f"gives a total group ceiling of ₹{group_budget:,} with a {consensus_stay} stay."
    )
    return GroupConsensus(
        safe_per_person_budget_inr=safe_per_person,
        recommended_group_budget_inr=group_budget,
        consensus_stay_preference=consensus_stay,
        shared_vibes=shared_vibes,
        summary=summary,
    )


def simplify_debts(
    members: list[GroupMember],
    expenses: list[GroupExpense],
) -> tuple[list[MemberBalance], list[SettlementTransfer]]:
    """
    Deterministic two-pointer greedy debt simplification algorithm.
    Computes net balances per member and minimizes the number of UPI
    settlement transfers required so everyone breaks even cleanly.
    """
    paid: dict[str, int] = {m.id: 0 for m in members}
    share: dict[str, int] = {m.id: 0 for m in members}
    by_id = {m.id: m for m in members}

    for exp in expenses:
        if exp.paid_by_member_id in paid:
            paid[exp.paid_by_member_id] += exp.amount_inr
        valid_split = [mid for mid in exp.split_among_member_ids if mid in share]
        if not valid_split:
            valid_split = list(share.keys())
        if not valid_split:
            continue
        base_share, remainder = divmod(exp.amount_inr, len(valid_split))
        for idx, mid in enumerate(valid_split):
            share[mid] += base_share + (1 if idx < remainder else 0)

    balances: list[MemberBalance] = []
    creditors: list[list] = []  # [member_id, amount_owed_to_them]
    debtors: list[list] = []    # [member_id, amount_they_owe]

    for member in members:
        net = paid[member.id] - share[member.id]
        balances.append(
            MemberBalance(
                member_id=member.id,
                member_name=member.name,
                paid_inr=paid[member.id],
                share_inr=share[member.id],
                net_balance_inr=net,
            )
        )
        if net > 0:
            creditors.append([member.id, net])
        elif net < 0:
            debtors.append([member.id, -net])

    creditors.sort(key=lambda item: item[1], reverse=True)
    debtors.sort(key=lambda item: item[1], reverse=True)

    settlements: list[SettlementTransfer] = []
    ci = 0
    di = 0
    while ci < len(creditors) and di < len(debtors):
        cred_id, cred_amt = creditors[ci]
        debt_id, debt_amt = debtors[di]
        transfer = min(cred_amt, debt_amt)
        if transfer > 0:
            cred = by_id[cred_id]
            debt = by_id[debt_id]
            upi_id = cred.upi_id or f"{cred.name.lower().replace(' ', '')}@upi"
            upi_query = urlencode(
                {
                    "pa": upi_id,
                    "pn": cred.name,
                    "am": str(transfer),
                    "cu": "INR",
                    "tn": f"lesGo trip split settlement from {debt.name}",
                }
            )
            settlements.append(
                SettlementTransfer(
                    from_member_id=debt.id,
                    from_name=debt.name,
                    to_member_id=cred.id,
                    to_name=cred.name,
                    to_upi_id=upi_id,
                    amount_inr=transfer,
                    upi_link=f"upi://pay?{upi_query}",
                )
            )
        creditors[ci][1] -= transfer
        debtors[di][1] -= transfer
        if creditors[ci][1] == 0:
            ci += 1
        if debtors[di][1] == 0:
            di += 1

    return balances, settlements


def _recalculate_poll_group(options: list[PollOption]) -> list[PollOption]:
    total_votes = sum(len(opt.voter_ids) for opt in options)
    max_votes = max((len(opt.voter_ids) for opt in options), default=0)
    for opt in options:
        opt.vote_count = len(opt.voter_ids)
        opt.vote_percent = round((opt.vote_count / total_votes) * 100, 1) if total_votes else 0.0
        opt.is_leading = max_votes > 0 and opt.vote_count == max_votes
    return options


class GroupTripManager:
    """In-memory manager for Group Trip Preferences, Live Voting & Expense Splitting."""

    def __init__(self) -> None:
        self._rooms: dict[str, GroupTripState] = {}

    def get_or_create(
        self,
        trip_id: str,
        destination: str,
        provider: TravelProviderAdapter,
    ) -> GroupTripState:
        if trip_id in self._rooms:
            return self._rooms[trip_id]

        persisted = trip_repository.get_group_state(trip_id)
        if persisted is not None:
            self._rooms[trip_id] = persisted
            return persisted

        dest = provider.get_destination(destination)
        hotels = provider.search_hotels(dest.name)
        activities = provider.get_day_activities(dest.name, days=5, travelers=3)
        flights = provider.search_flights("Lucknow", dest.name, travelers=3)

        members = [
            GroupMember(
                id="you",
                name="You",
                initials="YO",
                color=MEMBER_PALETTE[0],
                max_budget_inr=22000,
                preferred_stay="beachside" if dest.name == "Goa" else "central",
                preferred_vibes=dest.vibe_tags[:2],
                upi_id="you@okaxis",
            ),
            GroupMember(
                id="aarav",
                name="Aarav",
                initials="AA",
                color=MEMBER_PALETTE[1],
                max_budget_inr=20000,
                preferred_stay="beachside" if dest.name == "Goa" else "quiet",
                preferred_vibes=dest.vibe_tags[:3],
                upi_id="aarav@okhdfcbank",
            ),
            GroupMember(
                id="riya",
                name="Riya",
                initials="RI",
                color=MEMBER_PALETTE[2],
                max_budget_inr=25000,
                preferred_stay="luxury" if dest.name == "Udaipur" else "beachside",
                preferred_vibes=dest.vibe_tags[1:3] or dest.vibe_tags[:2],
                upi_id="riya@okicici",
            ),
        ]

        hotel_polls = [
            PollOption(
                id=f"poll-htl-{h.id}",
                category="hotel",
                title=h.name,
                subtitle=f"{h.area} · ★ {h.guest_rating}",
                price_label=f"₹{h.price_per_night_inr:,}/night",
                voter_ids=["you", "aarav"] if idx == 0 else (["riya"] if idx == 1 else []),
            )
            for idx, h in enumerate(hotels[:4])
        ]
        _recalculate_poll_group(hotel_polls)

        activity_polls = [
            PollOption(
                id=f"poll-act-{act.id}",
                category="activity",
                title=act.title,
                subtitle=f"Day {act.day} · {act.location}",
                price_label=f"₹{act.estimated_cost_inr:,}" if act.estimated_cost_inr else "Free",
                voter_ids=["you", "riya"] if idx == 0 else (["aarav"] if idx == 1 else []),
            )
            for idx, act in enumerate(activities[:4])
        ]
        _recalculate_poll_group(activity_polls)

        all_member_ids = [m.id for m in members]
        hotel_deposit = hotels[0].price_per_night_inr * 4 if hotels else 12000
        expenses = [
            GroupExpense(
                id="exp-seed-flights",
                title=f"Round-trip Flights ({dest.name})",
                category="flights",
                amount_inr=flights[0].total_price_inr,
                paid_by_member_id="you",
                split_among_member_ids=all_member_ids,
                created_at=_now_label(),
            ),
            GroupExpense(
                id="exp-seed-hotel",
                title=f"Hotel Stay Booking ({hotels[0].name if hotels else dest.name})",
                category="hotel",
                amount_inr=hotel_deposit,
                paid_by_member_id="aarav",
                split_among_member_ids=all_member_ids,
                created_at=_now_label(),
            ),
            GroupExpense(
                id="exp-seed-cab",
                title="Airport Pickup + Day 1 Transfers",
                category="transport",
                amount_inr=2400,
                paid_by_member_id="riya",
                split_among_member_ids=all_member_ids,
                created_at=_now_label(),
            ),
        ]

        state = self._rebuild_state(
            trip_id=trip_id,
            destination=dest.name,
            members=members,
            hotel_polls=hotel_polls,
            activity_polls=activity_polls,
            expenses=expenses,
        )
        self._rooms[trip_id] = state
        trip_repository.save_group_state(state)
        return state

    def add_member(
        self,
        trip_id: str,
        destination: str,
        payload: GroupMemberCreateRequest,
        provider: TravelProviderAdapter,
    ) -> GroupTripState:
        state = self.get_or_create(trip_id, destination, provider)
        clean_name = payload.name.strip()
        initials = "".join(part[0] for part in clean_name.split()[:2]).upper() or "TR"
        member = GroupMember(
            id=f"mem-{uuid.uuid4().hex[:6]}",
            name=clean_name,
            initials=initials[:2],
            color=MEMBER_PALETTE[len(state.members) % len(MEMBER_PALETTE)],
            max_budget_inr=payload.max_budget_inr,
            preferred_stay=payload.preferred_stay,
            preferred_vibes=payload.preferred_vibes,
            upi_id=payload.upi_id.strip() or f"{clean_name.lower().replace(' ', '')}@upi",
        )
        members = [*state.members, member]
        updated = self._rebuild_state(
            trip_id=state.trip_id,
            destination=state.destination,
            members=members,
            hotel_polls=state.hotel_polls,
            activity_polls=state.activity_polls,
            expenses=state.expenses,
        )
        self._rooms[trip_id] = updated
        trip_repository.save_group_state(updated)
        return updated

    def toggle_vote(
        self,
        trip_id: str,
        destination: str,
        member_id: str,
        option_id: str,
        provider: TravelProviderAdapter,
    ) -> GroupTripState:
        state = self.get_or_create(trip_id, destination, provider)
        for group in (state.hotel_polls, state.activity_polls):
            for opt in group:
                if opt.id == option_id:
                    if member_id in opt.voter_ids:
                        opt.voter_ids = [v for v in opt.voter_ids if v != member_id]
                    else:
                        opt.voter_ids = [*opt.voter_ids, member_id]
        _recalculate_poll_group(state.hotel_polls)
        _recalculate_poll_group(state.activity_polls)
        trip_repository.save_group_state(state)
        return state

    def add_expense(
        self,
        trip_id: str,
        destination: str,
        payload: GroupExpenseCreateRequest,
        provider: TravelProviderAdapter,
    ) -> GroupTripState:
        state = self.get_or_create(trip_id, destination, provider)
        expense = GroupExpense(
            id=f"exp-{uuid.uuid4().hex[:6]}",
            title=payload.title.strip(),
            category=payload.category,
            amount_inr=payload.amount_inr,
            paid_by_member_id=payload.paid_by_member_id,
            split_among_member_ids=payload.split_among_member_ids,
            created_at=_now_label(),
        )
        expenses = [expense, *state.expenses]
        updated = self._rebuild_state(
            trip_id=state.trip_id,
            destination=state.destination,
            members=state.members,
            hotel_polls=state.hotel_polls,
            activity_polls=state.activity_polls,
            expenses=expenses,
        )
        self._rooms[trip_id] = updated
        trip_repository.save_group_state(updated)
        return updated

    def delete_expense(
        self,
        trip_id: str,
        destination: str,
        expense_id: str,
        provider: TravelProviderAdapter,
    ) -> GroupTripState:
        state = self.get_or_create(trip_id, destination, provider)
        expenses = [e for e in state.expenses if e.id != expense_id]
        updated = self._rebuild_state(
            trip_id=state.trip_id,
            destination=state.destination,
            members=state.members,
            hotel_polls=state.hotel_polls,
            activity_polls=state.activity_polls,
            expenses=expenses,
        )
        self._rooms[trip_id] = updated
        trip_repository.save_group_state(updated)
        return updated

    def evict_cache(self, trip_id: str) -> None:
        self._rooms.pop(trip_id, None)

    @staticmethod
    def _rebuild_state(
        *,
        trip_id: str,
        destination: str,
        members: list[GroupMember],
        hotel_polls: list[PollOption],
        activity_polls: list[PollOption],
        expenses: list[GroupExpense],
    ) -> GroupTripState:
        consensus = compute_consensus(members)
        balances, settlements = simplify_debts(members, expenses)
        total_spend = sum(e.amount_inr for e in expenses)
        return GroupTripState(
            trip_id=trip_id,
            destination=destination,
            members=members,
            consensus=consensus,
            hotel_polls=hotel_polls,
            activity_polls=activity_polls,
            expenses=expenses,
            total_logged_spend_inr=total_spend,
            balances=balances,
            settlements=settlements,
        )


group_trip_manager = GroupTripManager()
