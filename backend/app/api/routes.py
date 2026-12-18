from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.adapters.mock_providers import MockTravelProvider
from app.domain.schemas import (
    DestinationSummary,
    GroupExpenseCreateRequest,
    GroupMemberCreateRequest,
    GroupTripState,
    GroupVoteRequest,
    HotelScoreRequest,
    HotelScoreResponse,
    PriceComparisonResponse,
    ReplanSimulationRequest,
    ReplanSimulationResponse,
    SurpriseDiscoveryRequest,
    SurpriseDiscoveryResponse,
    TripPlanRequest,
    TripPlanResponse,
)
from app.services.group_planner import group_trip_manager
from app.services.hotel_scorer import score_hotels
from app.services.planner import build_trip_plan
from app.services.price_comparator import compare_prices
from app.services.replanner import simulate_replan
from app.services.surprise_discovery import discover_surprise_trips
from app.services.trip_radar import radar_manager

router = APIRouter(prefix="/api/v1", tags=["lesgo"])
provider = MockTravelProvider()


@router.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "lesgo-backend", "phase": "1"}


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


@router.get("/prices/compare", response_model=PriceComparisonResponse)
def get_price_comparison(
    origin: str = Query(default="Lucknow"),
    destination: str = Query(default="Goa"),
    days: int = Query(default=5, ge=2, le=14),
    travelers: int = Query(default=3, ge=1, le=12),
) -> PriceComparisonResponse:
    return compare_prices(
        origin=origin,
        destination=destination,
        days=days,
        travelers=travelers,
        provider=provider,
    )


@router.websocket("/ws/trips/{trip_id}/radar")
async def trip_radar_socket(
    websocket: WebSocket,
    trip_id: str,
    destination: str = Query(default="Goa"),
) -> None:
    await radar_manager.connect(trip_id, destination, websocket)
    try:
        while True:
            event = await websocket.receive_json()
            await radar_manager.handle_event(trip_id, destination, event)
    except WebSocketDisconnect:
        radar_manager.disconnect(trip_id, websocket)


@router.post("/trips/surprise", response_model=SurpriseDiscoveryResponse)
def surprise_me_discovery(payload: SurpriseDiscoveryRequest) -> SurpriseDiscoveryResponse:
    return discover_surprise_trips(payload, provider)


@router.get("/trips/{trip_id}/group", response_model=GroupTripState)
def get_group_trip_state(
    trip_id: str,
    destination: str = Query(default="Goa"),
) -> GroupTripState:
    return group_trip_manager.get_or_create(trip_id, destination, provider)


@router.post("/trips/{trip_id}/group/members", response_model=GroupTripState)
def add_group_member(
    trip_id: str,
    payload: GroupMemberCreateRequest,
    destination: str = Query(default="Goa"),
) -> GroupTripState:
    return group_trip_manager.add_member(trip_id, destination, payload, provider)


@router.post("/trips/{trip_id}/group/vote", response_model=GroupTripState)
def cast_group_vote(
    trip_id: str,
    payload: GroupVoteRequest,
    destination: str = Query(default="Goa"),
) -> GroupTripState:
    return group_trip_manager.toggle_vote(
        trip_id, destination, payload.member_id, payload.option_id, provider
    )


@router.post("/trips/{trip_id}/group/expenses", response_model=GroupTripState)
def add_group_expense(
    trip_id: str,
    payload: GroupExpenseCreateRequest,
    destination: str = Query(default="Goa"),
) -> GroupTripState:
    return group_trip_manager.add_expense(trip_id, destination, payload, provider)


@router.delete("/trips/{trip_id}/group/expenses/{expense_id}", response_model=GroupTripState)
def delete_group_expense(
    trip_id: str,
    expense_id: str,
    destination: str = Query(default="Goa"),
) -> GroupTripState:
    return group_trip_manager.delete_expense(trip_id, destination, expense_id, provider)

