import type {
  DestinationSummary,
  HotelScoreRequest,
  HotelScoreResponse,
  ReplanSimulationRequest,
  ReplanSimulationResponse,
  TripPlanRequest,
  TripPlanResponse,
} from "@/types/waylo";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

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
  createTripPlan: (payload: TripPlanRequest) =>
    requestJson<TripPlanResponse>("/api/v1/trips/plan", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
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
};
