from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect

from app.adapters.live_providers import LiveTravelProvider
from app.db.repository import trip_repository
from app.domain.schemas import (
    BookingCheckoutRequest,
    BookingSagaRecord,
    ConciergeChatRequest,
    ConciergeChatResponse,
    DestinationSummary,
    DestinationWeatherResponse,
    GroupExpenseCreateRequest,
    GroupMemberCreateRequest,
    GroupTripState,
    GroupVoteRequest,
    HotelScoreRequest,
    HotelScoreResponse,
    PriceComparisonResponse,
    ProviderModeRequest,
    ProviderStatusResponse,
    ReplanSimulationRequest,
    ReplanSimulationResponse,
    SavedTripDetail,
    SavedTripSummary,
    SurpriseDiscoveryRequest,
    SurpriseDiscoveryResponse,
    TripPlanRequest,
    TripPlanResponse,
    TripUpdateRequest,
)
from app.services.ai_concierge import handle_concierge_message
from app.services.booking_saga import execute_booking_saga
from app.services.group_planner import group_trip_manager
from app.services.hotel_scorer import score_hotels
from app.services.planner import build_trip_plan
from app.services.price_comparator import compare_prices
from app.services.replanner import simulate_replan
from app.services.surprise_discovery import discover_surprise_trips
from app.services.trip_radar import radar_manager
from app.services.weather import get_destination_weather

router = APIRouter(prefix="/api/v1", tags=["lesgo"])
provider = LiveTravelProvider()


@router.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "lesgo-backend", "phase": "2-ready", "provider_mode": provider.mode}


@router.get("/providers/status", response_model=ProviderStatusResponse)
def get_provider_status() -> ProviderStatusResponse:
    return ProviderStatusResponse(**provider.status())


@router.post("/providers/mode", response_model=ProviderStatusResponse)
def set_provider_mode(payload: ProviderModeRequest) -> ProviderStatusResponse:
    provider.set_mode(payload.mode)
    return ProviderStatusResponse(**provider.status())


@router.post("/providers/cache/clear", response_model=ProviderStatusResponse)
def clear_provider_cache() -> ProviderStatusResponse:
    provider.cache.clear()
    return ProviderStatusResponse(**provider.status())


@router.get("/destinations", response_model=list[DestinationSummary])
def list_destinations() -> list[DestinationSummary]:
    return provider.list_destinations()


@router.get("/weather", response_model=DestinationWeatherResponse)
def get_weather_forecast(
    destination: str = Query(default="Goa"),
    days: int = Query(default=5, ge=2, le=10),
) -> DestinationWeatherResponse:
    return get_destination_weather(destination=destination, days=days)


@router.post("/trips/plan", response_model=TripPlanResponse)
def create_trip_plan(payload: TripPlanRequest) -> TripPlanResponse:
    plan = build_trip_plan(payload, provider)
    trip_repository.save_trip(plan, original_plan=plan, has_applied_replan=False)
    return plan


@router.get("/trips", response_model=list[SavedTripSummary])
def list_saved_trips(limit: int = Query(default=20, ge=1, le=50)) -> list[SavedTripSummary]:
    return trip_repository.list_trips(limit=limit)


@router.get("/trips/{trip_id}", response_model=SavedTripDetail)
def get_saved_trip(trip_id: str) -> SavedTripDetail:
    record = trip_repository.get_trip_record(trip_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Trip '{trip_id}' not found.")
    return SavedTripDetail(**record)


@router.put("/trips/{trip_id}", response_model=SavedTripDetail)
def update_saved_trip(trip_id: str, payload: TripUpdateRequest) -> SavedTripDetail:
    if payload.plan.trip_id != trip_id:
        raise HTTPException(status_code=400, detail="Trip ID in body does not match URL.")
    trip_repository.save_trip(
        payload.plan,
        original_plan=payload.original_plan,
        has_applied_replan=payload.has_applied_replan,
    )
    record = trip_repository.get_trip_record(trip_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Trip '{trip_id}' not found.")
    return SavedTripDetail(**record)


@router.delete("/trips/{trip_id}")
def delete_saved_trip(trip_id: str) -> dict[str, object]:
    deleted = trip_repository.delete_trip(trip_id)
    group_trip_manager.evict_cache(trip_id)
    radar_manager.evict_cache(trip_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Trip '{trip_id}' not found.")
    return {"deleted": True, "trip_id": trip_id}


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


@router.get("/trips/{trip_id}/bookings", response_model=list[BookingSagaRecord])
def list_trip_bookings(trip_id: str) -> list[BookingSagaRecord]:
    return trip_repository.list_bookings_for_trip(trip_id)


@router.post("/trips/{trip_id}/bookings/checkout", response_model=BookingSagaRecord)
def checkout_trip_booking(
    trip_id: str,
    payload: BookingCheckoutRequest,
) -> BookingSagaRecord:
    record = trip_repository.get_trip_record(trip_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Trip '{trip_id}' not found.")
    return execute_booking_saga(record["plan"], payload)


@router.post("/concierge/chat", response_model=ConciergeChatResponse)
def concierge_chat(payload: ConciergeChatRequest) -> ConciergeChatResponse:
    return handle_concierge_message(payload, provider)

