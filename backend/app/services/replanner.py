from __future__ import annotations

from copy import deepcopy

from app.domain.schemas import (
    ReplanAction,
    ReplanSimulationRequest,
    ReplanSimulationResponse,
)


def _shift_hhmm(time_str: str, add_minutes: int) -> str:
    hours, minutes = map(int, time_str.split(":"))
    total = (hours * 60 + minutes + add_minutes) % (24 * 60)
    return f"{total // 60:02d}:{total % 60:02d}"


def simulate_replan(request: ReplanSimulationRequest) -> ReplanSimulationResponse:
    """
    Dynamic Trip Replanning Simulator:
    Detects cascading impacts across flights, airport cabs, hotel check-in, and sightseeing,
    and returns concrete auto-adjustment proposals + updated itinerary.
    """
    plan = request.trip_plan
    adjusted = deepcopy(plan.itinerary)
    actions: list[ReplanAction] = []
    cost_delta = 0

    if request.disruption_type == "flight_delay":
        delay_mins = request.delay_hours * 60
        disruption_summary = (
            f"Outbound flight {plan.selected_flight.flight_number} delayed by {request.delay_hours}h "
            f"(new arrival {_shift_hhmm(plan.selected_flight.arrival_time, delay_mins)})."
        )
        impact_level = "high" if request.delay_hours >= 3 else "medium"

        for item in adjusted:
            if item.id == "core-flight-out":
                old_window = f"{item.start_time}–{item.end_time}"
                item.start_time = _shift_hhmm(item.start_time, delay_mins)
                item.end_time = _shift_hhmm(item.end_time, delay_mins)
                item.status = "adjusted"
                item.notes = f"Live delay detected (+{request.delay_hours}h). Downstream bookings synced."
                actions.append(
                    ReplanAction(
                        id="act-flight-shift",
                        component="flight",
                        title="Flight arrival rescheduled",
                        before=old_window,
                        after=f"{item.start_time}–{item.end_time}",
                        auto_action="Monitoring live airline status & gate updates",
                        severity="critical",
                    )
                )

            elif item.id == "core-cab-pickup":
                old_window = f"{item.start_time}–{item.end_time}"
                item.start_time = _shift_hhmm(item.start_time, delay_mins)
                item.end_time = _shift_hhmm(item.end_time, delay_mins)
                item.status = "adjusted"
                item.notes = "Airport pickup cab auto-shifted to avoid driver waiting charges."
                actions.append(
                    ReplanAction(
                        id="act-cab-shift",
                        component="transfer",
                        title="Airport transfer pickup shifted",
                        before=f"Pickup at {old_window.split('–')[0]}",
                        after=f"Pickup at {item.start_time} (₹0 wait fee)",
                        auto_action="Auto-reschedule Uber/transfer pickup window",
                        cost_delta_inr=0,
                        severity="warning",
                    )
                )

            elif item.id == "core-hotel-checkin":
                old_time = item.start_time
                item.start_time = _shift_hhmm(item.start_time, delay_mins)
                item.end_time = _shift_hhmm(item.end_time, delay_mins)
                item.status = "adjusted"
                item.notes = "Late check-in alert sent to hotel front desk so room stays held."
                actions.append(
                    ReplanAction(
                        id="act-hotel-late",
                        component="hotel",
                        title="Hotel late check-in notified",
                        before=f"Check-in at {old_time}",
                        after=f"Guaranteed late check-in at {item.start_time}",
                        auto_action="Notify hotel front desk to hold room & preserve booking",
                        cost_delta_inr=0,
                        severity="info",
                    )
                )

            elif item.day == 1 and item.category in ("sightseeing", "activity"):
                if request.delay_hours >= 3 and plan.days >= 2:
                    old_slot = f"Day 1 · {item.start_time}"
                    item.day = 2
                    item.start_time = "18:45"
                    item.end_time = "20:30"
                    item.status = "swapped"
                    item.notes = "Moved from Day 1 due to late arrival; replaced Day 1 evening with quick local dinner."
                    actions.append(
                        ReplanAction(
                            id=f"act-move-{item.id}",
                            component="itinerary",
                            title=f"Rescheduled '{item.title}'",
                            before=old_slot,
                            after="Day 2 · 18:45–20:30",
                            auto_action="Re-balanced Day 1 evening so travellers aren't rushed after landing",
                            cost_delta_inr=0,
                            severity="warning",
                        )
                    )
                else:
                    old_slot = f"{item.start_time}–{item.end_time}"
                    item.start_time = _shift_hhmm(item.start_time, delay_mins)
                    item.end_time = _shift_hhmm(item.end_time, delay_mins)
                    item.status = "adjusted"
                    actions.append(
                        ReplanAction(
                            id=f"act-shift-{item.id}",
                            component="itinerary",
                            title=f"Pushed '{item.title}' back",
                            before=old_slot,
                            after=f"{item.start_time}–{item.end_time}",
                            auto_action="Shifted evening stop to match hotel check-in",
                            severity="info",
                        )
                    )

    elif request.disruption_type == "heavy_rain":
        target_day = min(request.affected_day, plan.days)
        disruption_summary = (
            f"Heavy rain forecast on Day {target_day} in {plan.destination}. "
            "Outdoor activities swapped to weather-safe indoor alternatives."
        )
        impact_level = "medium"

        swapped_any = False
        for item in adjusted:
            if item.day == target_day and item.is_outdoor:
                old_title = item.title
                item.title = f"Indoor Backup: Local Cafe, Museum & Artisanal Market ({plan.destination})"
                item.is_outdoor = False
                item.status = "swapped"
                item.notes = f"Weather-safe swap for '{old_title}' due to rain alert."
                swapped_any = True
                actions.append(
                    ReplanAction(
                        id=f"act-rain-{item.id}",
                        component="itinerary",
                        title=f"Swapped outdoor stop on Day {target_day}",
                        before=old_title,
                        after=item.title,
                        auto_action="Hold water-sports/outdoor slot for next clear window & book indoor backup",
                        cost_delta_inr=-400 if item.estimated_cost_inr >= 400 else 0,
                        severity="warning",
                    )
                )
                if item.estimated_cost_inr >= 400:
                    item.estimated_cost_inr -= 400
                    cost_delta -= 400

        if not swapped_any:
            actions.append(
                ReplanAction(
                    id="act-rain-none",
                    component="itinerary",
                    title=f"Day {target_day} is already weather-safe",
                    before="No outdoor dependencies",
                    after="Schedule unchanged",
                    auto_action="Keep rain umbrella & cab buffer ready",
                    severity="info",
                )
            )

    else:  # cab_unavailable
        disruption_summary = (
            f"Primary airport transfer surge/unavailability on Day 1 in {plan.destination}. "
            "Fallback verified shuttle & hotel pickup option prepared."
        )
        impact_level = "low"
        cost_delta = 350
        for item in adjusted:
            if item.id == "core-cab-pickup":
                old_notes = item.title
                item.title = "Hotel-Verified Backup Sedan Transfer"
                item.estimated_cost_inr += cost_delta
                item.status = "swapped"
                item.notes = "Switched from surge-priced cab to fixed-rate hotel partner transfer."
                actions.append(
                    ReplanAction(
                        id="act-cab-fallback",
                        component="transfer",
                        title="Switched to hotel partner transfer",
                        before=old_notes,
                        after="Fixed-rate hotel sedan (+₹350 vs base estimate)",
                        auto_action="Confirm pickup placard with hotel concierge",
                        cost_delta_inr=cost_delta,
                        severity="warning",
                    )
                )

    adjusted.sort(key=lambda x: (x.day, x.start_time))
    updated_total = plan.budget.estimated_total_inr + cost_delta
    updated_remaining = plan.budget.total_budget_inr - updated_total

    return ReplanSimulationResponse(
        disruption_summary=disruption_summary,
        impact_level=impact_level,
        actions=actions,
        adjusted_itinerary=adjusted,
        updated_estimated_total_inr=updated_total,
        updated_remaining_inr=updated_remaining,
    )
