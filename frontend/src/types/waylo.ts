export type StayPreference = "beachside" | "central" | "quiet" | "luxury";

export interface DestinationSummary {
  code: string;
  name: string;
  region: string;
  tagline: string;
  ideal_days: number;
  vibe_tags: string[];
  base_flight_per_person: number;
  daily_food_per_person: number;
  daily_local_transport_group: number;
}

export interface HotelWeights {
  affordability: number;
  location: number;
  reviews: number;
  amenities: number;
}

export interface TripPlanRequest {
  origin: string;
  destination: string;
  days: number;
  travelers: number;
  budget_inr: number;
  stay_preference: StayPreference;
  include_sightseeing: boolean;
  hotel_weights: HotelWeights;
}

export interface FlightOption {
  id: string;
  airline: string;
  flight_number: string;
  origin: string;
  destination: string;
  departure_time: string;
  arrival_time: string;
  return_departure_time: string;
  return_arrival_time: string;
  duration_minutes: number;
  stops: number;
  price_per_person_inr: number;
  total_price_inr: number;
  cancellation_policy: string;
}

export interface HotelCandidate {
  id: string;
  name: string;
  destination: string;
  area: string;
  stay_style: StayPreference;
  price_per_night_inr: number;
  distance_to_key_spot_km: number;
  distance_label: string;
  guest_rating: number;
  review_count: number;
  amenities: string[];
  amenities_score: number;
  location_score: number;
  check_in_time: string;
  late_checkin_supported: boolean;
  free_cancellation_until: string;
}

export interface HotelScoreBreakdown {
  affordability: number;
  location: number;
  reviews: number;
  amenities: number;
}

export interface ScoredHotel {
  hotel: HotelCandidate;
  total_score: number;
  total_stay_cost_inr: number;
  rooms_needed: number;
  is_best_match: boolean;
  within_budget: boolean;
  breakdown: HotelScoreBreakdown;
  match_reason: string;
}

export interface HotelScoreRequest {
  destination: string;
  nights: number;
  travelers: number;
  target_hotel_budget_inr: number;
  stay_preference: StayPreference;
  weights: HotelWeights;
}

export interface HotelScoreResponse {
  destination: string;
  normalized_weights: HotelWeights;
  ranked_hotels: ScoredHotel[];
}

export interface BudgetLineItem {
  category: "flights" | "hotel" | "transport" | "food" | "activities";
  label: string;
  subtitle: string;
  estimated_inr: number;
  actual_inr?: number | null;
  share_percent: number;
}

export interface BudgetSummary {
  total_budget_inr: number;
  estimated_total_inr: number;
  remaining_inr: number;
  status: "under_budget" | "tight" | "over_budget";
  items: BudgetLineItem[];
}

export interface ItineraryItem {
  id: string;
  day: number;
  start_time: string;
  end_time: string;
  title: string;
  category:
    | "flight"
    | "transfer"
    | "checkin"
    | "sightseeing"
    | "food"
    | "activity"
    | "checkout";
  location: string;
  estimated_cost_inr: number;
  is_outdoor: boolean;
  status: "scheduled" | "adjusted" | "swapped" | "cancelled";
  notes: string;
}

export interface TripPlanResponse {
  trip_id: string;
  title: string;
  origin: string;
  destination: string;
  days: number;
  nights: number;
  travelers: number;
  stay_preference: string;
  budget: BudgetSummary;
  selected_flight: FlightOption;
  recommended_hotels: ScoredHotel[];
  selected_hotel_id: string;
  itinerary: ItineraryItem[];
  booking_readiness_note: string;
}

export type DisruptionType = "flight_delay" | "heavy_rain" | "cab_unavailable";

export interface ReplanSimulationRequest {
  trip_plan: TripPlanResponse;
  disruption_type: DisruptionType;
  delay_hours: number;
  affected_day: number;
}

export interface ReplanAction {
  id: string;
  component: "flight" | "transfer" | "hotel" | "itinerary";
  title: string;
  before: string;
  after: string;
  auto_action: string;
  cost_delta_inr: number;
  severity: "info" | "warning" | "critical";
}

export interface ReplanSimulationResponse {
  disruption_summary: string;
  impact_level: "low" | "medium" | "high";
  actions: ReplanAction[];
  adjusted_itinerary: ItineraryItem[];
  updated_estimated_total_inr: number;
  updated_remaining_inr: number;
}

export interface ProviderQuote {
  provider: string;
  provider_type: "direct" | "ota" | "metasearch" | "local";
  item_label: string;
  base_price_inr: number;
  taxes_inr: number;
  convenience_fee_inr: number;
  discount_inr: number;
  final_price_inr: number;
  cancellation_summary: string;
  perks: string[];
  booking_url: string;
  is_best_deal: boolean;
  savings_vs_highest_inr: number;
}

export interface PriceComparisonCategory {
  category: "flights" | "hotels" | "cabs";
  title: string;
  subtitle: string;
  best_provider: string;
  best_price_inr: number;
  max_savings_inr: number;
  quotes: ProviderQuote[];
}

export interface PriceComparisonResponse {
  origin: string;
  destination: string;
  days: number;
  travelers: number;
  total_potential_savings_inr: number;
  categories: PriceComparisonCategory[];
}

export interface RadarLandmark {
  id: string;
  name: string;
  kind: "hotel" | "spot" | "airport" | "food";
  x: number;
  y: number;
  lat: number;
  lng: number;
}

export interface MeetupPin {
  label: string;
  x: number;
  y: number;
  lat: number;
  lng: number;
  set_by: string;
  updated_at: string;
}

export interface RadarMember {
  id: string;
  name: string;
  initials: string;
  color: string;
  x: number;
  y: number;
  lat: number;
  lng: number;
  status: string;
  battery_percent: number;
  distance_to_meetup: string;
  eta_label: string;
  ghost_mode: boolean;
  is_self: boolean;
  last_seen: string;
}

export interface RadarState {
  trip_id: string;
  destination: string;
  center_lat: number;
  center_lng: number;
  sharing_scope: string;
  landmarks: RadarLandmark[];
  meetup_pin: MeetupPin;
  members: RadarMember[];
}

export interface DailyWeatherForecast {
  day: number;
  date: string;
  condition: string;
  weather_code: number;
  temp_min_c: number;
  temp_max_c: number;
  rain_probability_pct: number;
  precipitation_mm: number;
  is_rain_alert: boolean;
}

export interface DestinationWeatherResponse {
  destination: string;
  latitude: number;
  longitude: number;
  source: "live_open_meteo" | "fallback_seasonal";
  rain_alert_days: number[];
  recommendation: string;
  days: DailyWeatherForecast[];
}

export interface SurpriseDiscoveryRequest {
  origin: string;
  budget_inr: number;
  days: number;
  travelers: number;
  preferred_vibes: string[];
  stay_preference: StayPreference;
}

export interface SurpriseDestinationMatch {
  destination: DestinationSummary;
  fit_score: number;
  feasibility: "comfortable" | "tight" | "stretch" | "over_budget";
  estimated_total_inr: number;
  remaining_inr: number;
  per_person_inr: number;
  flights_inr: number;
  hotel_inr: number;
  transport_inr: number;
  food_inr: number;
  activities_inr: number;
  top_hotel_name: string;
  top_hotel_nightly_inr: number;
  matched_vibes: string[];
  highlights: string[];
  recommended_stay_preference: StayPreference;
}

export interface SurpriseDiscoveryResponse {
  origin: string;
  budget_inr: number;
  days: number;
  travelers: number;
  preferred_vibes: string[];
  affordable_count: number;
  matches: SurpriseDestinationMatch[];
}

export interface GroupMember {
  id: string;
  name: string;
  initials: string;
  color: string;
  max_budget_inr: number;
  preferred_stay: StayPreference;
  preferred_vibes: string[];
  upi_id: string;
}

export interface GroupConsensus {
  safe_per_person_budget_inr: number;
  recommended_group_budget_inr: number;
  consensus_stay_preference: StayPreference;
  shared_vibes: string[];
  summary: string;
}

export interface PollOption {
  id: string;
  category: "hotel" | "activity";
  title: string;
  subtitle: string;
  price_label: string;
  voter_ids: string[];
  vote_count: number;
  vote_percent: number;
  is_leading: boolean;
}

export interface GroupExpense {
  id: string;
  title: string;
  category: "flights" | "hotel" | "transport" | "food" | "activities" | "other";
  amount_inr: number;
  paid_by_member_id: string;
  split_among_member_ids: string[];
  created_at: string;
}

export interface MemberBalance {
  member_id: string;
  member_name: string;
  paid_inr: number;
  share_inr: number;
  net_balance_inr: number;
}

export interface SettlementTransfer {
  from_member_id: string;
  from_name: string;
  to_member_id: string;
  to_name: string;
  to_upi_id: string;
  amount_inr: number;
  upi_link: string;
}

export interface GroupTripState {
  trip_id: string;
  destination: string;
  members: GroupMember[];
  consensus: GroupConsensus;
  hotel_polls: PollOption[];
  activity_polls: PollOption[];
  expenses: GroupExpense[];
  total_logged_spend_inr: number;
  balances: MemberBalance[];
  settlements: SettlementTransfer[];
}

export interface SavedTripSummary {
  trip_id: string;
  title: string;
  origin: string;
  destination: string;
  days: number;
  travelers: number;
  budget_inr: number;
  estimated_total_inr: number;
  stay_preference: string;
  has_applied_replan: boolean;
  created_at: string;
  updated_at: string;
}

export interface SavedTripDetail {
  plan: TripPlanResponse;
  original_plan: TripPlanResponse;
  has_applied_replan: boolean;
  created_at: string;
  updated_at: string;
}

export type SagaFailureMode =
  | "none"
  | "hotel_sold_out_after_payment"
  | "payment_declined"
  | "transfer_unavailable";

export interface BookingSagaStep {
  step_index: number;
  code: string;
  phase: "forward" | "compensation" | "fallback";
  provider: string;
  title: string;
  status: "succeeded" | "failed" | "compensated" | "skipped";
  external_ref: string | null;
  amount_inr: number;
  latency_ms: number;
  detail: string;
}

export interface BookingSagaRecord {
  booking_id: string;
  trip_id: string;
  idempotency_key: string;
  simulate_failure: SagaFailureMode;
  status: "confirmed" | "rolled_back" | "partially_confirmed";
  idempotent_replay: boolean;
  total_payable_inr: number;
  refunded_inr: number;
  flight_pnr: string | null;
  hotel_confirmation: string | null;
  payment_id: string | null;
  refund_id: string | null;
  transfer_voucher: string | null;
  summary: string;
  steps: BookingSagaStep[];
  created_at: string;
}

export interface ProviderCacheStats {
  hits: number;
  misses: number;
  hit_rate_pct: number;
  entries: number;
  ttl_seconds: number;
}

export interface ProviderStatusResponse {
  mode: "mock" | "live";
  amadeus_configured: boolean;
  duffel_configured: boolean;
  open_meteo_enabled: boolean;
  last_flight_source: string;
  last_hotel_source: string;
  last_fallback_reason: string | null;
  cache: ProviderCacheStats;
}

export interface ConciergeToolTrace {
  tool_name: string;
  arguments: Record<string, unknown>;
  status: "ok" | "requires_approval" | "error";
  latency_ms: number;
  summary: string;
}

export interface ConciergeChatResponse {
  reply: string;
  engine: "gemini_live" | "deterministic_nlu";
  detected_intent:
    | "plan_trip"
    | "surprise_me"
    | "replan_disruption"
    | "compare_prices"
    | "check_weather"
    | "propose_booking"
    | "general_help";
  tool_calls: ConciergeToolTrace[];
  created_plan: TripPlanResponse | null;
  surprise_result: SurpriseDiscoveryResponse | null;
  replan_result: ReplanSimulationResponse | null;
  price_comparison: PriceComparisonResponse | null;
  weather_result: DestinationWeatherResponse | null;
  suggested_tab:
    | "overview"
    | "surprise"
    | "group"
    | "prices"
    | "hotels"
    | "itinerary"
    | "radar"
    | "replan"
    | "bookings"
    | null;
  requires_user_approval: boolean;
  quick_prompts: string[];
}






