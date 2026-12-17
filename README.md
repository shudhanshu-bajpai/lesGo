# lesGo — Less planning. More travelling.

End-to-end personal travel operating system built as a **Next.js (TypeScript + Tailwind CSS)** frontend and **Python / FastAPI** modular monolith backend.

## Phase 1 Modules
1. **Trip Planner & Budget Breakdown** — Generate a complete, bookable-style trip package (flights, stays, local transfers, meals, activities) with live budget tracking and day-by-day itinerary.
2. **Weighted Hotel Scoring Engine** — Deterministic multi-criteria ranking across *Affordability*, *Location Convenience*, *Guest Reviews*, and *Amenities* with real-time weight sliders.
3. **Dynamic Replanning Simulator** — Simulate disruptions (e.g., a 3-hour flight delay or heavy rain) and inspect cascading adjustments across airport transfers, hotel check-in, and day-1 sightseeing—with one-click apply.

## Architecture
- `backend/` — FastAPI modular monolith with clean `domain/`, `adapters/` (ready for Duffel, Expedia Rapid/Amadeus, Uber, Google Places/Routes in Phase 2), `services/`, and `api/`.
- `frontend/` — Next.js App Router dashboard consuming the FastAPI REST API.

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
