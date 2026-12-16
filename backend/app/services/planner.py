from __future__ import annotations

import uuid

from app.adapters.base import TravelProviderAdapter
from app.domain.schemas import (
    BudgetLineItem,
    BudgetSummary,
    ItineraryItem,
    TripPlanRequest,
    TripPlanResponse,
)
from app.services.hotel_scorer import score_hotels


def build_trip_plan(request: TripPlanRequest, provider: TravelProviderAdapter) -> TripPlanResponse:
    dest = provider.get_destination(request.destination)
    nights = max(1, request.days - 1)

    flights = provider.search_flights(request.origin, dest.name, request.travelers)
    selected_flight = flights[0]

    # Allocate ~25% of total budget as target hotel spend for scoring reference
    target_hotel_budget = max(4000, int(request.budget_inr * 0.25))
    hotel_candidates = provider.search_hotels(dest.name)
    _, ranked_hotels = score_hotels(
        candidates=hotel_candidates,
        nights=nights,
        travelers=request.travelers,
        target_hotel_budget_inr=target_hotel_budget,
        stay_preference=request.stay_preference,
        weights=request.hotel_weights,
    )
    best_hotel = ranked_hotels[0]

    # Transport, food, and activities estimates
    transport_cost = dest.daily_local_transport_group * request.days
    food_cost = dest.daily_food_per_person * request.travelers * request.days
    day_activities = (
        provider.get_day_activities(dest.name, request.days, request.travelers)
        if request.include_sightseeing
        else []
    )
    activities_cost = sum(item.estimated_cost_inr for item in day_activities)

    estimated_total = (
        selected_flight.total_price_inr
        + best_hotel.total_stay_cost_inr
        + transport_cost
        + food_cost
        + activities_cost
    )
    remaining = request.budget_inr - estimated_total

    if remaining < 0:
        budget_status = "over_budget"
    elif remaining < int(request.budget_inr * 0.08):
        budget_status = "tight"
    else:
        budget_status = "under_budget"

    def share(amount: int) -> float:
        return round((amount / max(1, estimated_total)) * 100, 1)

    budget_items = [
        BudgetLineItem(
            category="flights",
            label="Round-trip flights",
            subtitle=f"{selected_flight.origin} ↔ {selected_flight.destination} · {selected_flight.airline} ({selected_flight.flight_number})",
            estimated_inr=selected_flight.total_price_inr,
            share_percent=share(selected_flight.total_price_inr),
        ),
        BudgetLineItem(
            category="hotel",
            label="Hotel accommodation",
            subtitle=f"{nights} nights · {best_hotel.hotel.name} ({best_hotel.rooms_needed} room{'s' if best_hotel.rooms_needed > 1 else ''})",
            estimated_inr=best_hotel.total_stay_cost_inr,
            share_percent=share(best_hotel.total_stay_cost_inr),
        ),
        BudgetLineItem(
            category="transport",
            label="Local transportation",
            subtitle="Airport transfers + day-by-day sightseeing cabs",
            estimated_inr=transport_cost,
            share_percent=share(transport_cost),
        ),
        BudgetLineItem(
            category="food",
            label="Food and restaurants",
            subtitle=f"Estimated meals for {request.travelers} traveller{'s' if request.travelers > 1 else ''} × {request.days} days",
            estimated_inr=food_cost,
            share_percent=share(food_cost),
        ),
        BudgetLineItem(
            category="activities",
            label="Activities & sightseeing",
            subtitle=f"{len(day_activities)} curated stops & experiences" if day_activities else "Flexible free exploration",
            estimated_inr=activities_cost,
            share_percent=share(activities_cost),
        ),
    ]

    # Compose full operational itinerary (arrival flight -> airport cab -> check-in -> activities -> checkout -> return flight)
    itinerary: list[ItineraryItem] = [
        ItineraryItem(
            id="core-flight-out",
            day=1,
            start_time=selected_flight.departure_time,
            end_time=selected_flight.arrival_time,
            title=f"Flight {selected_flight.flight_number}: {selected_flight.origin} → {selected_flight.destination}",
            category="flight",
            location=f"{selected_flight.origin} Airport → {dest.code}",
            estimated_cost_inr=selected_flight.total_price_inr // 2,
            is_outdoor=False,
            notes=selected_flight.cancellation_policy,
        ),
        ItineraryItem(
            id="core-cab-pickup",
            day=1,
            start_time="12:25",
            end_time="13:20",
            title="Airport Pickup Cab to Hotel",
            category="transfer",
            location=f"{dest.code} Airport → {best_hotel.hotel.name}",
            estimated_cost_inr=1200,
            is_outdoor=False,
            notes="Pre-scheduled transfer synced to flight arrival.",
        ),
        ItineraryItem(
            id="core-hotel-checkin",
            day=1,
            start_time=best_hotel.hotel.check_in_time,
            end_time="14:45",
            title=f"Check-in at {best_hotel.hotel.name}",
            category="checkin",
            location=best_hotel.hotel.area,
            estimated_cost_inr=0,
            is_outdoor=False,
            notes=f"Free cancellation until {best_hotel.hotel.free_cancellation_until}.",
        ),
    ]

    itinerary.extend(day_activities)

    itinerary.extend(
        [
            ItineraryItem(
                id="core-hotel-checkout",
                day=request.days,
                start_time="12:30",
                end_time="13:00",
                title=f"Check-out from {best_hotel.hotel.name}",
                category="checkout",
                location=best_hotel.hotel.area,
                estimated_cost_inr=0,
                is_outdoor=False,
                notes="Luggage storage available if needed.",
            ),
            ItineraryItem(
                id="core-cab-drop",
                day=request.days,
                start_time="13:45",
                end_time="14:45",
                title="Airport Drop-off Cab",
                category="transfer",
                location=f"{best_hotel.hotel.name} → {dest.code} Airport",
                estimated_cost_inr=1200,
                is_outdoor=False,
                notes="Arrives 2 hours before return departure.",
            ),
            ItineraryItem(
                id="core-flight-return",
                day=request.days,
                start_time=selected_flight.return_departure_time,
                end_time=selected_flight.return_arrival_time,
                title=f"Return Flight: {selected_flight.destination} → {selected_flight.origin}",
                category="flight",
                location=f"{dest.code} → {selected_flight.origin} Airport",
                estimated_cost_inr=selected_flight.total_price_inr - (selected_flight.total_price_inr // 2),
                is_outdoor=False,
                notes="Online web check-in opens 48h before departure.",
            ),
        ]
    )

    itinerary.sort(key=lambda x: (x.day, x.start_time))

    return TripPlanResponse(
        trip_id=f"wyl-{uuid.uuid4().hex[:8]}",
        title=f"Your {dest.name} Trip",
        origin=selected_flight.origin,
        destination=dest.name,
        days=request.days,
        nights=nights,
        travelers=request.travelers,
        stay_preference=request.stay_preference,
        budget=BudgetSummary(
            total_budget_inr=request.budget_inr,
            estimated_total_inr=estimated_total,
            remaining_inr=remaining,
            status=budget_status,
            items=budget_items,
        ),
        selected_flight=selected_flight,
        recommended_hotels=ranked_hotels,
        selected_hotel_id=best_hotel.hotel.id,
        itinerary=itinerary,
        booking_readiness_note="Phase 1 illustrative estimate. Final live prices & cancellation terms are verified before payment in Phase 2.",
    )
