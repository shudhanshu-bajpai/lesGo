from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class DestinationSummary(BaseModel):
    code: str
    name: str
    region: str
    tagline: str
    ideal_days: int
    vibe_tags: list[str]
    base_flight_per_person: int
    daily_food_per_person: int
    daily_local_transport_group: int


class HotelWeights(BaseModel):
    affordability: float = Field(default=29.0, ge=0, le=100)
    location: float = Field(default=20.0, ge=0, le=100)
    reviews: float = Field(default=22.0, ge=0, le=100)
    amenities: float = Field(default=29.0, ge=0, le=100)


class TripPlanRequest(BaseModel):
    origin: str = Field(default="Lucknow", min_length=2)
    destination: str = Field(default="Goa", min_length=2)
    days: int = Field(default=5, ge=2, le=14)
    travelers: int = Field(default=3, ge=1, le=12)
    budget_inr: int = Field(default=60000, ge=5000, le=2000000)
    stay_preference: Literal["beachside", "central", "quiet", "luxury"] = "beachside"
    include_sightseeing: bool = True
    hotel_weights: HotelWeights = Field(default_factory=HotelWeights)


class FlightOption(BaseModel):
    id: str
    airline: str
    flight_number: str
    origin: str
    destination: str
    departure_time: str
    arrival_time: str
    return_departure_time: str
    return_arrival_time: str
    duration_minutes: int
    stops: int
    price_per_person_inr: int
    total_price_inr: int
    cancellation_policy: str


class HotelCandidate(BaseModel):
    id: str
    name: str
    destination: str
    area: str
    stay_style: Literal["beachside", "central", "quiet", "luxury"]
    price_per_night_inr: int
    distance_to_key_spot_km: float
    distance_label: str
    guest_rating: float = Field(ge=0, le=5)
    review_count: int
    amenities: list[str]
    amenities_score: float = Field(ge=0, le=100)
    location_score: float = Field(ge=0, le=100)
    check_in_time: str = "14:00"
    late_checkin_supported: bool = True
    free_cancellation_until: str = "48h before check-in"


class HotelScoreBreakdown(BaseModel):
    affordability: float
    location: float
    reviews: float
    amenities: float


class ScoredHotel(BaseModel):
    hotel: HotelCandidate
    total_score: float
    total_stay_cost_inr: int
    rooms_needed: int
    is_best_match: bool
    within_budget: bool
    breakdown: HotelScoreBreakdown
    match_reason: str


class HotelScoreRequest(BaseModel):
    destination: str = "Goa"
    nights: int = Field(default=4, ge=1, le=13)
    travelers: int = Field(default=3, ge=1, le=12)
    target_hotel_budget_inr: int = Field(default=15000, ge=1000)
    stay_preference: Literal["beachside", "central", "quiet", "luxury"] = "beachside"
    weights: HotelWeights = Field(default_factory=HotelWeights)


class HotelScoreResponse(BaseModel):
    destination: str
    normalized_weights: HotelWeights
    ranked_hotels: list[ScoredHotel]


class BudgetLineItem(BaseModel):
    category: Literal["flights", "hotel", "transport", "food", "activities"]
    label: str
    subtitle: str
    estimated_inr: int
    actual_inr: int | None = None
    share_percent: float


class ItineraryItem(BaseModel):
    id: str
    day: int
    start_time: str
    end_time: str
    title: str
    category: Literal["flight", "transfer", "checkin", "sightseeing", "food", "activity", "checkout"]
    location: str
    estimated_cost_inr: int
    is_outdoor: bool = False
    status: Literal["scheduled", "adjusted", "swapped", "cancelled"] = "scheduled"
    notes: str = ""


class BudgetSummary(BaseModel):
    total_budget_inr: int
    estimated_total_inr: int
    remaining_inr: int
    status: Literal["under_budget", "tight", "over_budget"]
    items: list[BudgetLineItem]


class TripPlanResponse(BaseModel):
    trip_id: str
    title: str
    origin: str
    destination: str
    days: int
    nights: int
    travelers: int
    stay_preference: str
    budget: BudgetSummary
    selected_flight: FlightOption
    recommended_hotels: list[ScoredHotel]
    selected_hotel_id: str
    itinerary: list[ItineraryItem]
    booking_readiness_note: str


class ReplanSimulationRequest(BaseModel):
    trip_plan: TripPlanResponse
    disruption_type: Literal["flight_delay", "heavy_rain", "cab_unavailable"] = "flight_delay"
    delay_hours: int = Field(default=3, ge=1, le=8)
    affected_day: int = Field(default=1, ge=1, le=14)


class ReplanAction(BaseModel):
    id: str
    component: Literal["flight", "transfer", "hotel", "itinerary"]
    title: str
    before: str
    after: str
    auto_action: str
    cost_delta_inr: int = 0
    severity: Literal["info", "warning", "critical"] = "warning"


class ReplanSimulationResponse(BaseModel):
    disruption_summary: str
    impact_level: Literal["low", "medium", "high"]
    actions: list[ReplanAction]
    adjusted_itinerary: list[ItineraryItem]
    updated_estimated_total_inr: int
    updated_remaining_inr: int


class ProviderQuote(BaseModel):
    provider: str
    provider_type: Literal["direct", "ota", "metasearch", "local"]
    item_label: str
    base_price_inr: int
    taxes_inr: int
    convenience_fee_inr: int
    discount_inr: int
    final_price_inr: int
    cancellation_summary: str
    perks: list[str]
    booking_url: str
    is_best_deal: bool
    savings_vs_highest_inr: int


class PriceComparisonCategory(BaseModel):
    category: Literal["flights", "hotels", "cabs"]
    title: str
    subtitle: str
    best_provider: str
    best_price_inr: int
    max_savings_inr: int
    quotes: list[ProviderQuote]


class PriceComparisonResponse(BaseModel):
    origin: str
    destination: str
    days: int
    travelers: int
    total_potential_savings_inr: int
    categories: list[PriceComparisonCategory]


class RadarLandmark(BaseModel):
    id: str
    name: str
    kind: Literal["hotel", "spot", "airport", "food"]
    x: float
    y: float
    lat: float = 15.5180
    lng: float = 73.7630


class MeetupPin(BaseModel):
    label: str
    x: float
    y: float
    lat: float = 15.5180
    lng: float = 73.7630
    set_by: str
    updated_at: str


class RadarMember(BaseModel):
    id: str
    name: str
    initials: str
    color: str
    x: float
    y: float
    lat: float = 15.5180
    lng: float = 73.7630
    status: str
    battery_percent: int
    distance_to_meetup: str
    eta_label: str
    ghost_mode: bool = False
    is_self: bool = False
    last_seen: str


class RadarState(BaseModel):
    trip_id: str
    destination: str
    center_lat: float = 15.5180
    center_lng: float = 73.7630
    sharing_scope: str
    landmarks: list[RadarLandmark]
    meetup_pin: MeetupPin
    members: list[RadarMember]


class DailyWeatherForecast(BaseModel):
    day: int
    date: str
    condition: str
    weather_code: int
    temp_min_c: float
    temp_max_c: float
    rain_probability_pct: int
    precipitation_mm: float
    is_rain_alert: bool


class DestinationWeatherResponse(BaseModel):
    destination: str
    latitude: float
    longitude: float
    source: Literal["live_open_meteo", "fallback_seasonal"]
    rain_alert_days: list[int]
    recommendation: str
    days: list[DailyWeatherForecast]


SagaFailureMode = Literal[
    "none",
    "hotel_sold_out_after_payment",
    "payment_declined",
    "transfer_unavailable",
]


class BookingSagaStep(BaseModel):
    step_index: int
    code: str
    phase: Literal["forward", "compensation", "fallback"]
    provider: str
    title: str
    status: Literal["succeeded", "failed", "compensated", "skipped"]
    external_ref: str | None = None
    amount_inr: int = 0
    latency_ms: int = 0
    detail: str


class BookingCheckoutRequest(BaseModel):
    idempotency_key: str = Field(min_length=4, max_length=120)
    simulate_failure: SagaFailureMode = "none"


class BookingSagaRecord(BaseModel):
    booking_id: str
    trip_id: str
    idempotency_key: str
    simulate_failure: SagaFailureMode
    status: Literal["confirmed", "rolled_back", "partially_confirmed"]
    idempotent_replay: bool = False
    total_payable_inr: int
    refunded_inr: int = 0
    flight_pnr: str | None = None
    hotel_confirmation: str | None = None
    payment_id: str | None = None
    refund_id: str | None = None
    transfer_voucher: str | None = None
    summary: str
    steps: list[BookingSagaStep]
    created_at: str


class ProviderCacheStats(BaseModel):
    hits: int
    misses: int
    hit_rate_pct: float
    entries: int
    ttl_seconds: int


class ProviderStatusResponse(BaseModel):
    mode: Literal["mock", "live"]
    amadeus_configured: bool
    duffel_configured: bool
    open_meteo_enabled: bool
    last_flight_source: str
    last_hotel_source: str
    last_fallback_reason: str | None = None
    cache: ProviderCacheStats


class ProviderModeRequest(BaseModel):
    mode: Literal["mock", "live"]


ConciergeIntent = Literal[
    "plan_trip",
    "surprise_me",
    "replan_disruption",
    "compare_prices",
    "check_weather",
    "propose_booking",
    "general_help",
]


class ConciergeToolTrace(BaseModel):
    tool_name: str
    arguments: dict[str, object]
    status: Literal["ok", "requires_approval", "error"] = "ok"
    latency_ms: int = 0
    summary: str


class ConciergeChatRequest(BaseModel):
    message: str = Field(min_length=2, max_length=1500)
    active_trip_id: str | None = None


class ConciergeChatResponse(BaseModel):
    reply: str
    engine: Literal["gemini_live", "deterministic_nlu"]
    detected_intent: ConciergeIntent
    tool_calls: list[ConciergeToolTrace] = Field(default_factory=list)
    created_plan: TripPlanResponse | None = None
    surprise_result: SurpriseDiscoveryResponse | None = None
    replan_result: ReplanSimulationResponse | None = None
    price_comparison: PriceComparisonResponse | None = None
    weather_result: DestinationWeatherResponse | None = None
    suggested_tab: Literal[
        "overview", "surprise", "group", "prices", "hotels", "itinerary", "radar", "replan", "bookings"
    ] | None = None
    requires_user_approval: bool = False
    quick_prompts: list[str] = Field(default_factory=list)


class SurpriseDiscoveryRequest(BaseModel):
    origin: str = Field(default="Lucknow", min_length=2)
    budget_inr: int = Field(default=20000, ge=5000, le=2000000)
    days: int = Field(default=4, ge=2, le=14)
    travelers: int = Field(default=1, ge=1, le=12)
    preferred_vibes: list[str] = Field(default_factory=list)
    stay_preference: Literal["beachside", "central", "quiet", "luxury"] = "central"


class SurpriseDestinationMatch(BaseModel):
    destination: DestinationSummary
    fit_score: float
    feasibility: Literal["comfortable", "tight", "stretch", "over_budget"]
    estimated_total_inr: int
    remaining_inr: int
    per_person_inr: int
    flights_inr: int
    hotel_inr: int
    transport_inr: int
    food_inr: int
    activities_inr: int
    top_hotel_name: str
    top_hotel_nightly_inr: int
    matched_vibes: list[str]
    highlights: list[str]
    recommended_stay_preference: Literal["beachside", "central", "quiet", "luxury"]


class SurpriseDiscoveryResponse(BaseModel):
    origin: str
    budget_inr: int
    days: int
    travelers: int
    preferred_vibes: list[str]
    affordable_count: int
    matches: list[SurpriseDestinationMatch]


class GroupMember(BaseModel):
    id: str
    name: str
    initials: str
    color: str
    max_budget_inr: int = Field(ge=2000)
    preferred_stay: Literal["beachside", "central", "quiet", "luxury"] = "beachside"
    preferred_vibes: list[str] = Field(default_factory=list)
    upi_id: str = ""


class GroupMemberCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    max_budget_inr: int = Field(ge=2000, le=500000)
    preferred_stay: Literal["beachside", "central", "quiet", "luxury"] = "beachside"
    preferred_vibes: list[str] = Field(default_factory=list)
    upi_id: str = ""


class GroupConsensus(BaseModel):
    safe_per_person_budget_inr: int
    recommended_group_budget_inr: int
    consensus_stay_preference: Literal["beachside", "central", "quiet", "luxury"]
    shared_vibes: list[str]
    summary: str


class PollOption(BaseModel):
    id: str
    category: Literal["hotel", "activity"]
    title: str
    subtitle: str
    price_label: str
    voter_ids: list[str] = Field(default_factory=list)
    vote_count: int = 0
    vote_percent: float = 0.0
    is_leading: bool = False


class GroupVoteRequest(BaseModel):
    member_id: str
    option_id: str


class GroupExpense(BaseModel):
    id: str
    title: str
    category: Literal["flights", "hotel", "transport", "food", "activities", "other"] = "other"
    amount_inr: int = Field(ge=1)
    paid_by_member_id: str
    split_among_member_ids: list[str]
    created_at: str


class GroupExpenseCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    category: Literal["flights", "hotel", "transport", "food", "activities", "other"] = "food"
    amount_inr: int = Field(ge=1, le=5000000)
    paid_by_member_id: str
    split_among_member_ids: list[str] = Field(min_length=1)


class MemberBalance(BaseModel):
    member_id: str
    member_name: str
    paid_inr: int
    share_inr: int
    net_balance_inr: int


class SettlementTransfer(BaseModel):
    from_member_id: str
    from_name: str
    to_member_id: str
    to_name: str
    to_upi_id: str
    amount_inr: int
    upi_link: str


class GroupTripState(BaseModel):
    trip_id: str
    destination: str
    members: list[GroupMember]
    consensus: GroupConsensus
    hotel_polls: list[PollOption]
    activity_polls: list[PollOption]
    expenses: list[GroupExpense]
    total_logged_spend_inr: int
    balances: list[MemberBalance]
    settlements: list[SettlementTransfer]


class SavedTripSummary(BaseModel):
    trip_id: str
    title: str
    origin: str
    destination: str
    days: int
    travelers: int
    budget_inr: int
    estimated_total_inr: int
    stay_preference: str
    has_applied_replan: bool = False
    created_at: str
    updated_at: str


class SavedTripDetail(BaseModel):
    plan: TripPlanResponse
    original_plan: TripPlanResponse
    has_applied_replan: bool = False
    created_at: str
    updated_at: str


class TripUpdateRequest(BaseModel):
    plan: TripPlanResponse
    original_plan: TripPlanResponse | None = None
    has_applied_replan: bool = False



