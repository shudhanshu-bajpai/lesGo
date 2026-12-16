from fastapi import APIRouter

from app.adapters.mock_providers import MockTravelProvider
from app.domain.schemas import (
    DestinationSummary,
    HotelScoreRequest,
    HotelScoreResponse,
    ReplanSimulationRequest,
    ReplanSimulationResponse,
    TripPlanRequest,
    TripPlanResponse,
)
from app.services.hotel_scorer import score_hotels
from app.services.planner import build_trip_plan
from app.services.replanner import simulate_replan

router = APIRouter(prefix="/api/v1", tags=["waylo"])
provider = MockTravelProvider()


@router.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "waylo-backend", "phase": "1"}


@router.get("/destinations", response_model=list[DestinationSummary])
def list_destinations() -> list[DestinationSummary]:
    return provider.list_destinations()


@router.post("/trips/plan", response_model=TripPlanResponse)
def create_trip_plan(payload: TripPlanRequest) -> TripPlanResponse:
    return build_trip_plan(payload, provider)


@router.post("/hotels/score", response_model=HotelScoreResponse)
def rank_hotels(payload: HotelScoreRequest) -> HotelScoreResponse:
    candidates = provider.search_hotels(payload.destination)
    normalized, ranked = score_hotels(
        candidates=candidates,
        nights=payload.nights,
        travelers=payload.travelers,
        target_hotel_budget_inr=payload.target_hotel_budget_inr,
        stay_preference=payload.stay_preference,
        weights=payload.weights,
    )
    return HotelScoreResponse(
        destination=payload.destination,
        normalized_weights=normalized,
        ranked_hotels=ranked,
    )


@router.post("/trips/replan", response_model=ReplanSimulationResponse)
def replan_trip(payload: ReplanSimulationRequest) -> ReplanSimulationResponse:
    return simulate_replan(payload)
