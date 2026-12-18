import type {
  BookingSagaRecord,
  ConciergeChatResponse,
  DestinationSummary,
  DestinationWeatherResponse,
  GroupTripState,
  HotelScoreRequest,
  HotelScoreResponse,
  PriceComparisonResponse,
  ProviderStatusResponse,
  ReplanSimulationRequest,
  ReplanSimulationResponse,
  SagaFailureMode,
  SavedTripDetail,
  SavedTripSummary,
  StayPreference,
  SurpriseDiscoveryRequest,
  SurpriseDiscoveryResponse,
  TripPlanRequest,
  TripPlanResponse,
} from "@/types/waylo";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export function getRadarWsUrl(tripId: string, destination: string): string {
  const wsBase = API_BASE.replace(/^http/, "ws");
  const params = new URLSearchParams({ destination });
  return `${wsBase}/api/v1/ws/trips/${encodeURIComponent(tripId)}/radar?${params.toString()}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText);
    throw new Error(`API ${res.status}: ${detail || "Request failed"}`);
  }
  return (await res.json()) as T;
}

export function formatInr(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const formatted = Math.abs(Math.round(amount)).toLocaleString("en-IN");
  return `${sign}₹${formatted}`;
}

export const wayloApi = {
  health: () => requestJson<{ status: string; service: string; phase: string }>("/api/v1/health"),
  listDestinations: () => requestJson<DestinationSummary[]>("/api/v1/destinations"),
  getWeather: (destination: string, days: number) =>
    requestJson<DestinationWeatherResponse>(
      `/api/v1/weather?destination=${encodeURIComponent(destination)}&days=${days}`
    ),
  createTripPlan: (payload: TripPlanRequest) =>
    requestJson<TripPlanResponse>("/api/v1/trips/plan", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listTrips: (limit = 15) =>
    requestJson<SavedTripSummary[]>(`/api/v1/trips?limit=${limit}`),
  getTrip: (tripId: string) =>
    requestJson<SavedTripDetail>(`/api/v1/trips/${encodeURIComponent(tripId)}`),
  updateTrip: (
    tripId: string,
    payload: {
      plan: TripPlanResponse;
      original_plan?: TripPlanResponse;
      has_applied_replan: boolean;
    }
  ) =>
    requestJson<SavedTripDetail>(`/api/v1/trips/${encodeURIComponent(tripId)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteTrip: (tripId: string) =>
    requestJson<{ deleted: boolean; trip_id: string }>(
      `/api/v1/trips/${encodeURIComponent(tripId)}`,
      { method: "DELETE" }
    ),
  scoreHotels: (payload: HotelScoreRequest) =>
    requestJson<HotelScoreResponse>("/api/v1/hotels/score", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  simulateReplan: (payload: ReplanSimulationRequest) =>
    requestJson<ReplanSimulationResponse>("/api/v1/trips/replan", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  comparePrices: (params: {
    origin: string;
    destination: string;
    days: number;
    travelers: number;
  }) => {
    const query = new URLSearchParams({
      origin: params.origin,
      destination: params.destination,
      days: String(params.days),
      travelers: String(params.travelers),
    });
    return requestJson<PriceComparisonResponse>(`/api/v1/prices/compare?${query.toString()}`);
  },
  discoverSurprise: (payload: SurpriseDiscoveryRequest) =>
    requestJson<SurpriseDiscoveryResponse>("/api/v1/trips/surprise", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getGroupState: (tripId: string, destination: string) =>
    requestJson<GroupTripState>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/group?destination=${encodeURIComponent(destination)}`
    ),
  addGroupMember: (
    tripId: string,
    destination: string,
    payload: {
      name: string;
      max_budget_inr: number;
      preferred_stay: StayPreference;
      preferred_vibes: string[];
      upi_id: string;
    }
  ) =>
    requestJson<GroupTripState>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/group/members?destination=${encodeURIComponent(destination)}`,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  castGroupVote: (tripId: string, destination: string, memberId: string, optionId: string) =>
    requestJson<GroupTripState>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/group/vote?destination=${encodeURIComponent(destination)}`,
      {
        method: "POST",
        body: JSON.stringify({ member_id: memberId, option_id: optionId }),
      }
    ),
  addGroupExpense: (
    tripId: string,
    destination: string,
    payload: {
      title: string;
      category: "flights" | "hotel" | "transport" | "food" | "activities" | "other";
      amount_inr: number;
      paid_by_member_id: string;
      split_among_member_ids: string[];
    }
  ) =>
    requestJson<GroupTripState>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/group/expenses?destination=${encodeURIComponent(destination)}`,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  deleteGroupExpense: (tripId: string, destination: string, expenseId: string) =>
    requestJson<GroupTripState>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/group/expenses/${encodeURIComponent(expenseId)}?destination=${encodeURIComponent(destination)}`,
      { method: "DELETE" }
    ),
  listBookings: (tripId: string) =>
    requestJson<BookingSagaRecord[]>(`/api/v1/trips/${encodeURIComponent(tripId)}/bookings`),
  checkoutBooking: (
    tripId: string,
    payload: { idempotency_key: string; simulate_failure: SagaFailureMode }
  ) =>
    requestJson<BookingSagaRecord>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/bookings/checkout`,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  getProviderStatus: () => requestJson<ProviderStatusResponse>("/api/v1/providers/status"),
  setProviderMode: (mode: "mock" | "live") =>
    requestJson<ProviderStatusResponse>("/api/v1/providers/mode", {
      method: "POST",
      body: JSON.stringify({ mode }),
    }),
  clearProviderCache: () =>
    requestJson<ProviderStatusResponse>("/api/v1/providers/cache/clear", { method: "POST" }),
  conciergeChat: (message: string, activeTripId?: string | null) =>
    requestJson<ConciergeChatResponse>("/api/v1/concierge/chat", {
      method: "POST",
      body: JSON.stringify({ message, active_trip_id: activeTripId ?? null }),
    }),
};
