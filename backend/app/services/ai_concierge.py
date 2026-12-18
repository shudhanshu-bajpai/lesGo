from __future__ import annotations

import json
import re
import time
import urllib.request
from typing import Any

from app.adapters.base import TravelProviderAdapter
from app.core.config import settings
from app.db.repository import trip_repository
from app.domain.schemas import (
    ConciergeChatRequest,
    ConciergeChatResponse,
    ConciergeIntent,
    ConciergeToolTrace,
    ReplanSimulationRequest,
    SurpriseDiscoveryRequest,
    TripPlanRequest,
)
from app.services.planner import build_trip_plan
from app.services.price_comparator import compare_prices
from app.services.replanner import simulate_replan
from app.services.surprise_discovery import discover_surprise_trips
from app.services.weather import get_destination_weather

KNOWN_ORIGINS = [
    "lucknow",
    "delhi",
    "new delhi",
    "mumbai",
    "bengaluru",
    "bangalore",
    "hyderabad",
    "chennai",
    "kolkata",
    "pune",
    "ahmedabad",
    "chandigarh",
]

KNOWN_DESTINATIONS = [
    "goa",
    "jaipur",
    "manali",
    "kerala",
    "rishikesh",
    "udaipur",
    "pondicherry",
    "coorg",
]

VIBE_KEYWORDS: dict[str, list[str]] = {
    "Beach": ["beach", "coastal", "sea", "shack", "water sport"],
    "Mountains": ["mountain", "hill", "snow", "himalaya", "valley"],
    "Adventure": ["adventure", "rafting", "trek", "paragliding", "thrill"],
    "Heritage": ["heritage", "fort", "palace", "history", "royal"],
    "Cafes": ["cafe", "coffee", "bakery", "chill"],
    "Nature": ["nature", "waterfall", "backwater", "forest", "greenery"],
    "Quiet": ["quiet", "peaceful", "relaxed", "calm"],
    "Budget": ["budget", "cheap", "sasta", "affordable"],
    "Luxury": ["luxury", "resort", "5 star", "premium"],
}


def _extract_budget_inr(text: str) -> int | None:
    # Matches ₹60,000, Rs 20000, 60k, 1.5 lakh, budget 45000
    lakh_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:lakh|lac)\b", text, re.IGNORECASE)
    if lakh_match:
        return int(float(lakh_match.group(1)) * 100_000)

    k_match = re.search(r"(?:₹|rs\.?|inr|budget|under|around)?\s*(\d+(?:\.\d+)?)\s*k\b", text, re.IGNORECASE)
    if k_match:
        val = int(float(k_match.group(1)) * 1000)
        if 3000 <= val <= 2_000_000:
            return val

    num_match = re.search(r"(?:₹|rs\.?|inr|budget(?:\s*(?:is|hai|of))?)\s*(\d[\d,]{3,7})", text, re.IGNORECASE)
    if num_match:
        val = int(num_match.group(1).replace(",", ""))
        if 3000 <= val <= 2_000_000:
            return val

    bare_match = re.search(r"\b(\d{2},\d{3}|\d{5,6})\b", text)
    if bare_match:
        val = int(bare_match.group(1).replace(",", ""))
        if 5000 <= val <= 2_000_000:
            return val
    return None


def _extract_days(text: str) -> int | None:
    m = re.search(r"\b(\d{1,2})\s*(?:days?|din|nights?)\b", text, re.IGNORECASE)
    if m:
        val = int(m.group(1))
        if 2 <= val <= 14:
            return val
    return None


def _extract_travelers(text: str) -> int | None:
    if re.search(r"\bsolo\b|\bakele\b|\balone\b", text, re.IGNORECASE):
        return 1
    if re.search(r"\bcouple\b", text, re.IGNORECASE):
        return 2
    m = re.search(
        r"\b(\d{1,2})\s*(?:friends?|dost|people|log|travellers?|travelers?|adults?|persons?|pax)\b",
        text,
        re.IGNORECASE,
    )
    if m:
        return max(1, min(12, int(m.group(1))))
    return None


def _extract_stay_preference(text: str) -> str:
    lower = text.lower()
    if any(w in lower for w in ("beach", "sea", "ocean", "coast")):
        return "beachside"
    if any(w in lower for w in ("luxury", "5 star", "resort", "premium", "palace")):
        return "luxury"
    if any(w in lower for w in ("quiet", "peaceful", "calm", "nature", "hill")):
        return "quiet"
    return "central"


def _extract_route(text: str) -> tuple[str | None, str | None]:
    lower = text.lower()
    origin: str | None = None
    destination: str | None = None

    # Pattern: "<origin> se <dest>" or "from <origin> to <dest>"
    hinglish_route = re.search(r"\b([a-z ]{3,20}?)\s+se\s+([a-z]{3,20})\b", lower)
    if hinglish_route:
        o_cand = hinglish_route.group(1).strip().split()[-1]
        d_cand = hinglish_route.group(2).strip()
        if o_cand in KNOWN_ORIGINS:
            origin = o_cand.title()
        if d_cand in KNOWN_DESTINATIONS:
            destination = d_cand.title()

    eng_route = re.search(r"\bfrom\s+([a-z ]{3,20}?)\s+to\s+([a-z]{3,20})\b", lower)
    if eng_route:
        o_cand = eng_route.group(1).strip()
        d_cand = eng_route.group(2).strip()
        if o_cand in KNOWN_ORIGINS:
            origin = o_cand.title()
        if d_cand in KNOWN_DESTINATIONS:
            destination = d_cand.title()

    if destination is None:
        for dest in KNOWN_DESTINATIONS:
            if re.search(rf"\b{re.escape(dest)}\b", lower):
                destination = dest.title()
                break

    if origin is None:
        for city in KNOWN_ORIGINS:
            if destination and city == destination.lower():
                continue
            if re.search(rf"\b{re.escape(city)}\b", lower):
                origin = city.title()
                break

    return origin, destination


def _extract_vibes(text: str) -> list[str]:
    lower = text.lower()
    found: list[str] = []
    for vibe, words in VIBE_KEYWORDS.items():
        if any(w in lower for w in words):
            found.append(vibe)
    return found


def _polish_with_gemini_if_configured(user_message: str, structured_summary: str) -> tuple[str, bool]:
    """Optional Gemini prose polish when LESGO_GEMINI_API_KEY is configured."""
    if not settings.gemini_api_key:
        return structured_summary, False
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key}"
    )
    payload = {
        "system_instruction": {
            "parts": [
                {
                    "text": (
                        "You are lesGo AI Travel Concierge. Rewrite the verified tool summary into a "
                        "crisp, warm 2-3 sentence reply matching the user's language (English or Hinglish). "
                        "Never invent numbers or prices not in the summary."
                    )
                }
            ]
        },
        "contents": [
            {
                "role": "user",
                "parts": [{"text": f"User asked: {user_message}\n\nVerified tool result:\n{structured_summary}"}],
            }
        ],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 180},
    }
    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5.0) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        parts = (((body.get("candidates") or [{}])[0].get("content") or {}).get("parts") or [])
        text = "".join(str(p.get("text") or "") for p in parts).strip()
        if text:
            return text, True
    except Exception:
        pass
    return structured_summary, False


def handle_concierge_message(
    request: ConciergeChatRequest,
    provider: TravelProviderAdapter,
) -> ConciergeChatResponse:
    text = request.message.strip()
    lower = text.lower()
    active_record = (
        trip_repository.get_trip_record(request.active_trip_id)
        if request.active_trip_id
        else None
    )
    active_plan = active_record["plan"] if active_record else None

    origin, destination = _extract_route(text)
    budget_inr = _extract_budget_inr(text)
    days = _extract_days(text)
    travelers = _extract_travelers(text)
    vibes = _extract_vibes(text)
    stay_pref = _extract_stay_preference(text)

    # 1. BOOKING APPROVAL GUARD (never auto-executes checkout without explicit user click!)
    if any(w in lower for w in ("book now", "checkout", "confirm booking", "pay now", "book this trip", "book kar")):
        trace = ConciergeToolTrace(
            tool_name="booking.propose_checkout",
            arguments={"trip_id": active_plan.trip_id if active_plan else None},
            status="requires_approval",
            latency_ms=4,
            summary="Prepared booking summary — explicit user approval required before payment capture.",
        )
        base_reply = (
            f"I've prepared your **{active_plan.title}** package "
            f"(₹{active_plan.budget.estimated_total_inr:,}) for checkout. "
            "For your safety, lesGo never deducts payment automatically — click **Open Direct Bookings Saga** "
            "below to review cancellation terms and confirm with an idempotency key."
            if active_plan
            else "First tell me where you'd like to go (or your budget for Surprise Me), and then I'll prepare the booking checkout for your approval."
        )
        reply, used_gemini = _polish_with_gemini_if_configured(text, base_reply)
        return ConciergeChatResponse(
            reply=reply,
            engine="gemini_live" if used_gemini else "deterministic_nlu",
            detected_intent="propose_booking",
            tool_calls=[trace],
            suggested_tab="bookings" if active_plan else "overview",
            requires_user_approval=True,
            quick_prompts=[
                "Compare flight & hotel prices across sites first",
                "Check live weather before booking",
            ],
        )

    # 2. DYNAMIC REPLANNING (flight delay / heavy rain / cab surge)
    if any(w in lower for w in ("delay", "late", "rain", "barish", "baarish", "cab unavailable", "replan", "adjust schedule")):
        if active_plan is None:
            active_plan = build_trip_plan(TripPlanRequest(), provider)
            trip_repository.save_trip(active_plan, original_plan=active_plan, has_applied_replan=False)

        disruption: Any = "flight_delay"
        delay_hours = 3
        affected_day = 1
        if any(w in lower for w in ("rain", "barish", "baarish", "weather")):
            disruption = "heavy_rain"
            day_m = re.search(r"day\s*(\d)", lower)
            affected_day = int(day_m.group(1)) if day_m else 2
        elif "cab" in lower or "uber" in lower or "taxi" in lower:
            disruption = "cab_unavailable"
        else:
            hr_m = re.search(r"(\d)\s*(?:h|hr|hrs|hour|hours|ghant[ae])", lower)
            if hr_m:
                delay_hours = max(1, min(6, int(hr_m.group(1))))

        t0 = time.monotonic()
        replan_res = simulate_replan(
            ReplanSimulationRequest(
                trip_plan=active_plan,
                disruption_type=disruption,
                delay_hours=delay_hours,
                affected_day=affected_day,
            )
        )
        ms = max(1, int((time.monotonic() - t0) * 1000))
        trace = ConciergeToolTrace(
            tool_name="replanner.simulate_disruption",
            arguments={
                "trip_id": active_plan.trip_id,
                "disruption_type": disruption,
                "delay_hours": delay_hours,
                "affected_day": affected_day,
            },
            latency_ms=ms,
            summary=f"Prepared {len(replan_res.actions)} coordinated adjustment(s) ({replan_res.impact_level} impact).",
        )
        base_reply = (
            f"{replan_res.disruption_summary} I prepared **{len(replan_res.actions)} coordinated adjustments** "
            f"(impact: {replan_res.impact_level}) across transfers, hotel check-in, and sightseeing. "
            "Review them below and click **Apply Adjustments to Itinerary** to update your live schedule."
        )
        reply, used_gemini = _polish_with_gemini_if_configured(text, base_reply)
        return ConciergeChatResponse(
            reply=reply,
            engine="gemini_live" if used_gemini else "deterministic_nlu",
            detected_intent="replan_disruption",
            tool_calls=[trace],
            replan_result=replan_res,
            suggested_tab="replan",
            quick_prompts=[
                "Check live weather for this destination",
                "Compare prices across MakeMyTrip, Agoda & Direct",
            ],
        )

    # 3. LIVE WEATHER CHECK
    if any(w in lower for w in ("weather", "mausam", "forecast", "temperature")):
        target_dest = destination or (active_plan.destination if active_plan else "Goa")
        target_days = days or (active_plan.days if active_plan else 5)
        t0 = time.monotonic()
        weather_res = get_destination_weather(target_dest, target_days)
        ms = max(1, int((time.monotonic() - t0) * 1000))
        trace = ConciergeToolTrace(
            tool_name="weather.get_open_meteo_forecast",
            arguments={"destination": target_dest, "days": target_days},
            latency_ms=ms,
            summary=f"{weather_res.source}: {len(weather_res.days)} days fetched, {len(weather_res.rain_alert_days)} rain alert day(s).",
        )
        first = weather_res.days[0]
        base_reply = (
            f"Weather for **{weather_res.destination}** ({weather_res.source.replace('_', ' ')}): "
            f"Day 1 is **{first.condition}** ({round(first.temp_min_c)}°C–{round(first.temp_max_c)}°C, "
            f"{first.rain_probability_pct}% rain chance). {weather_res.recommendation}"
        )
        reply, used_gemini = _polish_with_gemini_if_configured(text, base_reply)
        return ConciergeChatResponse(
            reply=reply,
            engine="gemini_live" if used_gemini else "deterministic_nlu",
            detected_intent="check_weather",
            tool_calls=[trace],
            weather_result=weather_res,
            suggested_tab="itinerary",
            quick_prompts=[
                f"Simulate heavy rain on Day 2 in {target_dest}",
                f"Compare prices for {target_dest}",
            ],
        )

    # 4. CROSS-SITE PRICE COMPARISON
    if any(w in lower for w in ("compare", "cheapest", "makemytrip", "agoda", "booking.com", "price", "sasta")):
        comp_origin = origin or (active_plan.origin if active_plan else "Lucknow")
        comp_dest = destination or (active_plan.destination if active_plan else "Goa")
        comp_days = days or (active_plan.days if active_plan else 5)
        comp_trav = travelers or (active_plan.travelers if active_plan else 3)
        t0 = time.monotonic()
        price_res = compare_prices(comp_origin, comp_dest, comp_days, comp_trav, provider)
        ms = max(1, int((time.monotonic() - t0) * 1000))
        trace = ConciergeToolTrace(
            tool_name="pricing.compare_cross_site",
            arguments={"origin": comp_origin, "destination": comp_dest, "days": comp_days, "travelers": comp_trav},
            latency_ms=ms,
            summary=f"Found up to ₹{price_res.total_potential_savings_inr:,} in total savings across 3 categories.",
        )
        best_parts = ", ".join(
            f"{c.title}: {c.best_provider} (₹{c.best_price_inr:,})" for c in price_res.categories
        )
        base_reply = (
            f"Compared true final prices (including hidden convenience fees & coupons) for **{comp_dest}**: "
            f"{best_parts}. You can save up to **₹{price_res.total_potential_savings_inr:,}** overall."
        )
        reply, used_gemini = _polish_with_gemini_if_configured(text, base_reply)
        return ConciergeChatResponse(
            reply=reply,
            engine="gemini_live" if used_gemini else "deterministic_nlu",
            detected_intent="compare_prices",
            tool_calls=[trace],
            price_comparison=price_res,
            suggested_tab="prices",
            quick_prompts=[
                "Proceed to book this trip",
                "Simulate a 3-hour flight delay",
            ],
        )

    # 5. SURPRISE ME (budget/days given WITHOUT a specific destination, or explicit "surprise"/"koi achhi trip")
    wants_surprise = (
        destination is None
        and (
            budget_inr is not None
            or days is not None
            or any(w in lower for w in ("surprise", "suggest", "koi achhi", "kahan jau", "where should", "recommend"))
        )
    )
    if wants_surprise:
        req = SurpriseDiscoveryRequest(
            origin=origin or (active_plan.origin if active_plan else "Lucknow"),
            budget_inr=budget_inr or 20000,
            days=days or 4,
            travelers=travelers or 1,
            preferred_vibes=vibes,
            stay_preference=stay_pref,  # type: ignore[arg-type]
        )
        t0 = time.monotonic()
        surprise_res = discover_surprise_trips(req, provider)
        ms = max(1, int((time.monotonic() - t0) * 1000))
        top = surprise_res.matches[0]
        trace = ConciergeToolTrace(
            tool_name="discovery.surprise_me",
            arguments={
                "origin": req.origin,
                "budget_inr": req.budget_inr,
                "days": req.days,
                "travelers": req.travelers,
                "vibes": req.preferred_vibes,
            },
            latency_ms=ms,
            summary=f"Ranked {len(surprise_res.matches)} destinations ({surprise_res.affordable_count} within budget). Top pick: {top.destination.name}.",
        )
        top_three = ", ".join(
            f"**{m.destination.name}** (₹{m.estimated_total_inr:,}, {m.feasibility})"
            for m in surprise_res.matches[:3]
        )
        base_reply = (
            f"For **₹{req.budget_inr:,}** over **{req.days} days** ({req.travelers} traveller"
            f"{'s' if req.travelers > 1 else ''}), **{surprise_res.affordable_count} destinations** fit your budget! "
            f"Top matches: {top_three}. Click any match below to launch its full trip plan."
        )
        reply, used_gemini = _polish_with_gemini_if_configured(text, base_reply)
        return ConciergeChatResponse(
            reply=reply,
            engine="gemini_live" if used_gemini else "deterministic_nlu",
            detected_intent="surprise_me",
            tool_calls=[trace],
            surprise_result=surprise_res,
            suggested_tab="surprise",
            quick_prompts=[
                f"Plan a {req.days}-day {top.destination.name} trip from {req.origin} for ₹{req.budget_inr:,}",
                "Check live weather for Goa",
            ],
        )

    # 6. PLAN SPECIFIC TRIP (e.g., "Mujhe Lucknow se Goa jaana hai, 5 din, 3 friends, ₹60,000")
    if destination is not None:
        trip_req = TripPlanRequest(
            origin=origin or (active_plan.origin if active_plan else "Lucknow"),
            destination=destination,
            days=days or 5,
            travelers=travelers or 3,
            budget_inr=budget_inr or 60000,
            stay_preference=stay_pref,  # type: ignore[arg-type]
            include_sightseeing=True,
        )
        t0 = time.monotonic()
        new_plan = build_trip_plan(trip_req, provider)
        trip_repository.save_trip(new_plan, original_plan=new_plan, has_applied_replan=False)
        ms = max(1, int((time.monotonic() - t0) * 1000))

        best_hotel = new_plan.recommended_hotels[0]
        trace = ConciergeToolTrace(
            tool_name="planner.create_trip_plan",
            arguments={
                "origin": trip_req.origin,
                "destination": trip_req.destination,
                "days": trip_req.days,
                "travelers": trip_req.travelers,
                "budget_inr": trip_req.budget_inr,
                "stay_preference": trip_req.stay_preference,
            },
            latency_ms=ms,
            summary=f"Created & saved {new_plan.trip_id} (Est. ₹{new_plan.budget.estimated_total_inr:,}).",
        )
        status_phrase = (
            f"₹{new_plan.budget.remaining_inr:,} under budget"
            if new_plan.budget.remaining_inr >= 0
            else f"₹{abs(new_plan.budget.remaining_inr):,} over budget"
        )
        base_reply = (
            f"Built & saved **{new_plan.title}** ({new_plan.origin} ↔ {new_plan.destination}, "
            f"{new_plan.days} days, {new_plan.travelers} travellers)! Estimated cost is "
            f"**₹{new_plan.budget.estimated_total_inr:,}** ({status_phrase}), paired with "
            f"**{best_hotel.hotel.name}** (score {best_hotel.total_score}/100)."
        )
        reply, used_gemini = _polish_with_gemini_if_configured(text, base_reply)
        return ConciergeChatResponse(
            reply=reply,
            engine="gemini_live" if used_gemini else "deterministic_nlu",
            detected_intent="plan_trip",
            tool_calls=[trace],
            created_plan=new_plan,
            suggested_tab="overview",
            quick_prompts=[
                "Compare flight & hotel prices across sites",
                "Flight 3 ghante delay ho gayi, schedule adjust karo",
                "Book this trip now",
            ],
        )

    # 7. GENERAL HELP
    return ConciergeChatResponse(
        reply=(
            "I'm **lesGo AI Concierge**! Try asking me in English or Hinglish:\n"
            "• Plan a trip: *\"Mujhe Lucknow se Goa jaana hai, 5 din, 3 friends, ₹60,000 budget, beachside hotel\"*\n"
            "• Surprise Me: *\"Mere paas ₹20,000 hain aur 4 din ki chhutti hai. Koi achhi trip plan karo.\"*\n"
            "• Live Replan: *\"Flight 3 hours delay ho gayi, adjust schedule\"*\n"
            "• Compare Prices / Weather / Checkout."
        ),
        engine="deterministic_nlu",
        detected_intent="general_help",
        tool_calls=[],
        quick_prompts=[
            "Mujhe Lucknow se Goa jaana hai, 5 din ke liye, 3 friends, ₹60,000 budget, beachside hotel",
            "Mere paas ₹20,000 hain aur 4 din ki chhutti hai. Koi achhi trip plan karo.",
            "Flight 3 ghante delay ho gayi, schedule adjust karo",
            "Compare flight and hotel prices across sites",
        ],
    )
