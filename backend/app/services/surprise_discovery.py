from __future__ import annotations

from app.adapters.base import TravelProviderAdapter
from app.domain.schemas import (
    HotelWeights,
    SurpriseDestinationMatch,
    SurpriseDiscoveryRequest,
    SurpriseDiscoveryResponse,
)
from app.services.hotel_scorer import score_hotels


def discover_surprise_trips(
    request: SurpriseDiscoveryRequest,
    provider: TravelProviderAdapter,
) -> SurpriseDiscoveryResponse:
    """
    Budget-first destination discovery ("Surprise Me"):
    Evaluates every destination against the user's budget, days, travellers,
    and preferred vibes to produce ranked, directly launchable trip packages.
    """
    nights = max(1, request.days - 1)
    wanted_vibes = {v.strip().lower() for v in request.preferred_vibes if v.strip()}

    matches: list[SurpriseDestinationMatch] = []

    for dest in provider.list_destinations():
        flights = provider.search_flights(request.origin, dest.name, request.travelers)
        flight_cost = flights[0].total_price_inr

        # Pick budget-conscious hotel scoring weights for Surprise Me discovery
        target_hotel_budget = max(2500, int(request.budget_inr * 0.28))
        candidates = provider.search_hotels(dest.name)
        _, ranked_hotels = score_hotels(
            candidates=candidates,
            nights=nights,
            travelers=request.travelers,
            target_hotel_budget_inr=target_hotel_budget,
            stay_preference=request.stay_preference,
            weights=HotelWeights(
                affordability=45.0,
                location=20.0,
                reviews=20.0,
                amenities=15.0,
            ),
        )
        best_hotel = ranked_hotels[0]
        hotel_cost = best_hotel.total_stay_cost_inr

        transport_cost = dest.daily_local_transport_group * request.days
        food_cost = dest.daily_food_per_person * request.travelers * request.days
        activities = provider.get_day_activities(dest.name, request.days, request.travelers)
        activities_cost = sum(act.estimated_cost_inr for act in activities)

        estimated_total = flight_cost + hotel_cost + transport_cost + food_cost + activities_cost
        remaining = request.budget_inr - estimated_total
        ratio = estimated_total / max(1, request.budget_inr)

        if ratio <= 0.90:
            feasibility = "comfortable"
            budget_score = 95.0 - abs(0.80 - ratio) * 20.0
        elif ratio <= 1.0:
            feasibility = "tight"
            budget_score = 84.0 - (ratio - 0.90) * 60.0
        elif ratio <= 1.15:
            feasibility = "stretch"
            budget_score = 68.0 - (ratio - 1.0) * 120.0
        else:
            feasibility = "over_budget"
            budget_score = max(18.0, 48.0 - (ratio - 1.15) * 80.0)

        dest_vibes_lower = {v.lower(): v for v in dest.vibe_tags}
        matched_vibes = [
            dest_vibes_lower[v] for v in wanted_vibes if v in dest_vibes_lower
        ]
        if wanted_vibes:
            vibe_score = 45.0 + (len(matched_vibes) / len(wanted_vibes)) * 55.0
        else:
            vibe_score = 82.0

        day_diff = abs(request.days - dest.ideal_days)
        duration_score = max(55.0, 100.0 - day_diff * 12.0)

        fit_score = round(
            min(100.0, max(10.0, 0.55 * budget_score + 0.30 * vibe_score + 0.15 * duration_score)),
            1,
        )

        highlights = [act.title for act in activities[:3]]

        matches.append(
            SurpriseDestinationMatch(
                destination=dest,
                fit_score=fit_score,
                feasibility=feasibility,  # type: ignore[arg-type]
                estimated_total_inr=estimated_total,
                remaining_inr=remaining,
                per_person_inr=round(estimated_total / max(1, request.travelers)),
                flights_inr=flight_cost,
                hotel_inr=hotel_cost,
                transport_inr=transport_cost,
                food_inr=food_cost,
                activities_inr=activities_cost,
                top_hotel_name=best_hotel.hotel.name,
                top_hotel_nightly_inr=best_hotel.hotel.price_per_night_inr,
                matched_vibes=matched_vibes,
                highlights=highlights,
                recommended_stay_preference=best_hotel.hotel.stay_style,
            )
        )

    feasibility_order = {"comfortable": 0, "tight": 1, "stretch": 2, "over_budget": 3}
    matches.sort(key=lambda m: (feasibility_order[m.feasibility], -m.fit_score))
    affordable_count = sum(1 for m in matches if m.feasibility in ("comfortable", "tight"))

    return SurpriseDiscoveryResponse(
        origin=request.origin.strip().title(),
        budget_inr=request.budget_inr,
        days=request.days,
        travelers=request.travelers,
        preferred_vibes=request.preferred_vibes,
        affordable_count=affordable_count,
        matches=matches,
    )
