# lesGo — Less planning. More travelling.

End-to-end personal travel operating system built as a **Next.js (TypeScript + Tailwind CSS)** frontend and **Python / FastAPI** modular monolith backend.

## Built Modules
1. **Trip Overview & Budget Intelligence** — Interactive SVG donut chart, itemized breakdown, and Estimated vs Actual spend tracker across 8 Indian destinations.
2. **AI Travel Concierge (Phase 4)** — English & Hinglish natural-language agent with transparent tool-call traces (`planner`, `surprise_me`, `replanner`, `pricing`, `weather`), optional Gemini prose polish, and user-approved booking guard.
3. **Surprise Me Discovery** — Budget-first destination comparison across 8 cities (*Goa, Jaipur, Manali, Kerala, Rishikesh, Udaipur, Pondicherry, Coorg*) with feasibility badges and one-click trip launch.
4. **Group Trip Planner** — Individual budget/vibe consensus, live hotel & activity voting, and minimum-transfer UPI expense splitting.
5. **Cross-Site Price Compare** — True final price comparison exposing hidden platform fees & coupons across flights, hotels, and cabs.
6. **Weighted Hotel Match Engine** — Deterministic multi-criteria ranking across Affordability, Location, Guest Reviews, and Amenities.
7. **Live Itinerary & Open-Meteo Weather** — Coordinated day-by-day schedule with real Open-Meteo forecasts and 1-click Rain Auto-Replan.
8. **Live Squad Map & Radar** — Real interactive Leaflet/OpenStreetMap map + WebSocket rooms, Haversine GPS distance/ETA, Meetup Pin drop, and Ghost Mode.
9. **Autopilot Replanner** — Simulates flight delays, heavy rain, and cab surges with cascading before/after adjustments.
10. **Direct Bookings Saga & Live Sandbox Adapter** — Idempotent 4-step booking coordinator with reverse-order rollback & graceful fallback, SQLite persistence, shareable `/trips/[tripId]` links, TTL caching, and Amadeus/Duffel sandbox support (`backend/.env.example`).

## Quick Start

### 1. Backend (FastAPI)
```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
