from __future__ import annotations

import math

from app.domain.schemas import (
    HotelCandidate,
    HotelScoreBreakdown,
    HotelWeights,
    ScoredHotel,
)


def normalize_weights(weights: HotelWeights) -> HotelWeights:
    total = weights.affordability + weights.location + weights.reviews + weights.amenities
    if total <= 0:
        return HotelWeights(affordability=25.0, location=25.0, reviews=25.0, amenities=25.0)
    return HotelWeights(
        affordability=round((weights.affordability / total) * 100, 1),
        location=round((weights.location / total) * 100, 1),
        reviews=round((weights.reviews / total) * 100, 1),
        amenities=round((weights.amenities / total) * 100, 1),
    )


def score_hotels(
    candidates: list[HotelCandidate],
    nights: int,
    travelers: int,
    target_hotel_budget_inr: int,
    stay_preference: str,
    weights: HotelWeights,
) -> tuple[HotelWeights, list[ScoredHotel]]:
    """
    Deterministic multi-criteria hotel scoring engine (no LLM required).
    Scores each candidate on [0, 100] across:
      - Affordability (relative to nightly budget & peer range)
      - Location convenience (proximity + stay style alignment)
      - Guest reviews (rating adjusted by review volume confidence)
      - Amenities (property facilities)
    """
    norm = normalize_weights(weights)
    rooms_needed = max(1, math.ceil(travelers / 3))
    target_nightly = max(1000.0, target_hotel_budget_inr / max(1, nights * rooms_needed))

    prices = [h.price_per_night_inr for h in candidates]
    min_price = min(prices) if prices else 1500
    max_price = max(prices) if prices else 5000
    price_span = max(1, max_price - min_price)

    scored: list[ScoredHotel] = []

    for hotel in candidates:
        total_stay_cost = hotel.price_per_night_inr * nights * rooms_needed
        within_budget = total_stay_cost <= target_hotel_budget_inr * 1.1

        # 1. Affordability score: rewards staying under target nightly rate + peer competitiveness
        budget_ratio = hotel.price_per_night_inr / target_nightly
        if budget_ratio <= 1.0:
            budget_fit = 82.0 + (1.0 - budget_ratio) * 18.0
        else:
            budget_fit = max(25.0, 82.0 - (budget_ratio - 1.0) * 65.0)
        relative_price = 100.0 - ((hotel.price_per_night_inr - min_price) / price_span) * 35.0
        affordability_score = round(min(100.0, max(20.0, 0.7 * budget_fit + 0.3 * relative_price)), 1)

        # 2. Location score: base location score + bonus if matches user's stay style
        style_bonus = 6.0 if hotel.stay_style == stay_preference else -4.0
        location_score = round(min(100.0, max(35.0, hotel.location_score + style_bonus)), 1)

        # 3. Reviews score: 5-star normalized with Bayesian-style confidence boost from review count
        rating_base = (hotel.guest_rating / 5.0) * 92.0
        confidence_boost = min(8.0, math.log10(max(10, hotel.review_count)) * 2.5)
        reviews_score = round(min(100.0, rating_base + confidence_boost), 1)

        # 4. Amenities score
        amenities_score = round(hotel.amenities_score, 1)

        total_score = round(
            (
                affordability_score * norm.affordability
                + location_score * norm.location
                + reviews_score * norm.reviews
                + amenities_score * norm.amenities
            )
            / 100.0,
            1,
        )

        # Build concise match reason from top contributing dimensions
        dims = {
            "affordability": affordability_score,
            "location convenience": location_score,
            "guest reviews": reviews_score,
            "amenities": amenities_score,
        }
        top_two = sorted(dims.items(), key=lambda item: item[1], reverse=True)[:2]
        reason = f"Strong {top_two[0][0]} ({top_two[0][1]}) & {top_two[1][0]} ({top_two[1][1]})"
        if hotel.stay_style == stay_preference:
            reason += f" · matches {stay_preference} vibe"

        scored.append(
            ScoredHotel(
                hotel=hotel,
                total_score=total_score,
                total_stay_cost_inr=total_stay_cost,
                rooms_needed=rooms_needed,
                is_best_match=False,
                within_budget=within_budget,
                breakdown=HotelScoreBreakdown(
                    affordability=affordability_score,
                    location=location_score,
                    reviews=reviews_score,
                    amenities=amenities_score,
                ),
                match_reason=reason,
            )
        )

    scored.sort(key=lambda item: item.total_score, reverse=True)
    if scored:
        scored[0].is_best_match = True

    return norm, scored
