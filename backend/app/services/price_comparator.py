from __future__ import annotations

from app.adapters.base import TravelProviderAdapter
from app.domain.schemas import (
    PriceComparisonCategory,
    PriceComparisonResponse,
    ProviderQuote,
)


def compare_prices(
    origin: str,
    destination: str,
    days: int,
    travelers: int,
    provider: TravelProviderAdapter,
) -> PriceComparisonResponse:
    """
    Normalizes quotes across multiple travel providers into a transparent
    final-price comparison (base + taxes + convenience fee - discount).
    Phase 2 swaps these quote builders with cached affiliate/metasearch feeds.
    """
    dest = provider.get_destination(destination)
    nights = max(1, days - 1)
    flights = provider.search_flights(origin, dest.name, travelers)
    hotels = provider.search_hotels(dest.name)

    base_flight = flights[0].total_price_inr
    base_hotel = hotels[0].price_per_night_inr * nights * max(1, (travelers + 2) // 3)
    base_cab = dest.daily_local_transport_group * days

    flight_quotes = _rank_quotes(
        [
            ProviderQuote(
                provider="IndiGo Direct",
                provider_type="direct",
                item_label=f"{flights[0].origin} ↔ {flights[0].destination} ({flights[0].flight_number})",
                base_price_inr=int(base_flight * 0.86),
                taxes_inr=int(base_flight * 0.12),
                convenience_fee_inr=0,
                discount_inr=450,
                final_price_inr=0,
                cancellation_summary="Free date change up to 24h · ₹0 convenience fee",
                perks=["Zero convenience fee", "Direct airline PNR", "Instant refund credit"],
                booking_url=f"https://www.goindigo.in/?origin={origin}&dest={dest.code}",
                is_best_deal=False,
                savings_vs_highest_inr=0,
            ),
            ProviderQuote(
                provider="MakeMyTrip",
                provider_type="ota",
                item_label=f"{flights[0].origin} ↔ {flights[0].destination} ({flights[0].flight_number})",
                base_price_inr=int(base_flight * 0.86),
                taxes_inr=int(base_flight * 0.12),
                convenience_fee_inr=999,
                discount_inr=800,
                final_price_inr=0,
                cancellation_summary="₹3,000 airline fee + ₹400 OTA handling",
                perks=["MMTBLACK coupon applied", "UPI / EMI options"],
                booking_url=f"https://www.makemytrip.com/flights/",
                is_best_deal=False,
                savings_vs_highest_inr=0,
            ),
            ProviderQuote(
                provider="Cleartrip",
                provider_type="ota",
                item_label=f"{flights[0].origin} ↔ {flights[0].destination} ({flights[0].flight_number})",
                base_price_inr=int(base_flight * 0.86),
                taxes_inr=int(base_flight * 0.12),
                convenience_fee_inr=650,
                discount_inr=900,
                final_price_inr=0,
                cancellation_summary="ClearChoice free reschedule add-on available",
                perks=["CTFLY bank offer", "Low convenience fee"],
                booking_url="https://www.cleartrip.com/flights",
                is_best_deal=False,
                savings_vs_highest_inr=0,
            ),
            ProviderQuote(
                provider="Skyscanner → EaseMyTrip",
                provider_type="metasearch",
                item_label=f"{flights[0].origin} ↔ {flights[0].destination} ({flights[0].flight_number})",
                base_price_inr=int(base_flight * 0.87),
                taxes_inr=int(base_flight * 0.12),
                convenience_fee_inr=0,
                discount_inr=300,
                final_price_inr=0,
                cancellation_summary="Standard airline cancellation rules",
                perks=["₹0 convenience fee promo"],
                booking_url="https://www.skyscanner.co.in/",
                is_best_deal=False,
                savings_vs_highest_inr=0,
            ),
        ]
    )

    hotel_quotes = _rank_quotes(
        [
            ProviderQuote(
                provider="Agoda",
                provider_type="ota",
                item_label=f"{hotels[0].name} · {nights} nights",
                base_price_inr=int(base_hotel * 0.89),
                taxes_inr=int(base_hotel * 0.12),
                convenience_fee_inr=0,
                discount_inr=1150,
                final_price_inr=0,
                cancellation_summary=f"Free cancellation ({hotels[0].free_cancellation_until})",
                perks=["App-exclusive insider drop", "Pay at property option"],
                booking_url="https://www.agoda.com/",
                is_best_deal=False,
                savings_vs_highest_inr=0,
            ),
            ProviderQuote(
                provider="Booking.com",
                provider_type="ota",
                item_label=f"{hotels[0].name} · {nights} nights",
                base_price_inr=int(base_hotel * 0.91),
                taxes_inr=int(base_hotel * 0.12),
                convenience_fee_inr=0,
                discount_inr=700,
                final_price_inr=0,
                cancellation_summary="Free cancellation · No prepayment needed",
                perks=["Genius Level 1 discount", "Free breakfast included"],
                booking_url="https://www.booking.com/",
                is_best_deal=False,
                savings_vs_highest_inr=0,
            ),
            ProviderQuote(
                provider="Goibibo",
                provider_type="ota",
                item_label=f"{hotels[0].name} · {nights} nights",
                base_price_inr=int(base_hotel * 0.90),
                taxes_inr=int(base_hotel * 0.12),
                convenience_fee_inr=350,
                discount_inr=900,
                final_price_inr=0,
                cancellation_summary="Free cancellation up to 24h before check-in",
                perks=["goCash+ discount", "Instant confirmation"],
                booking_url="https://www.goibibo.com/hotels/",
                is_best_deal=False,
                savings_vs_highest_inr=0,
            ),
            ProviderQuote(
                provider="Hotel Direct",
                provider_type="direct",
                item_label=f"{hotels[0].name} · {nights} nights",
                base_price_inr=int(base_hotel * 0.93),
                taxes_inr=int(base_hotel * 0.12),
                convenience_fee_inr=0,
                discount_inr=600,
                final_price_inr=0,
                cancellation_summary="Flexible late check-in & complimentary upgrade if available",
                perks=["Free airport pickup perk", "Guaranteed late check-in"],
                booking_url="https://example.com/hotel-direct",
                is_best_deal=False,
                savings_vs_highest_inr=0,
            ),
        ]
    )

    cab_quotes = _rank_quotes(
        [
            ProviderQuote(
                provider="Uber Intercity & Airport",
                provider_type="direct",
                item_label=f"{dest.name} Airport Transfers + Local Sightseeing ({days}d)",
                base_price_inr=int(base_cab * 0.94),
                taxes_inr=int(base_cab * 0.05),
                convenience_fee_inr=120,
                discount_inr=250,
                final_price_inr=0,
                cancellation_summary="Free cancel up to 60 mins before pickup",
                perks=["Live driver tracking", "Flight-synced pickup"],
                booking_url="https://m.uber.com/",
                is_best_deal=False,
                savings_vs_highest_inr=0,
            ),
            ProviderQuote(
                provider="Ola Outstation / Rentals",
                provider_type="direct",
                item_label=f"{dest.name} Airport Transfers + Local Sightseeing ({days}d)",
                base_price_inr=int(base_cab * 0.96),
                taxes_inr=int(base_cab * 0.05),
                convenience_fee_inr=150,
                discount_inr=200,
                final_price_inr=0,
                cancellation_summary="₹100 fee if cancelled within 30 mins",
                perks=["Sedan AC guaranteed"],
                booking_url="https://www.olacabs.com/",
                is_best_deal=False,
                savings_vs_highest_inr=0,
            ),
            ProviderQuote(
                provider="Local Verified Partner Sedan",
                provider_type="local",
                item_label=f"{dest.name} Fixed-Rate Airport + Full-Day Cab",
                base_price_inr=int(base_cab * 0.90),
                taxes_inr=int(base_cab * 0.05),
                convenience_fee_inr=0,
                discount_inr=0,
                final_price_inr=0,
                cancellation_summary="Zero surge guarantee · Pay driver via UPI",
                perks=["No surge pricing", "Local sightseeing driver"],
                booking_url="https://example.com/local-cab",
                is_best_deal=False,
                savings_vs_highest_inr=0,
            ),
        ]
    )

    categories = [
        PriceComparisonCategory(
            category="flights",
            title="Round-Trip Flights",
            subtitle=f"{flights[0].origin} ↔ {dest.name} · {travelers} traveller{'s' if travelers > 1 else ''}",
            best_provider=flight_quotes[0].provider,
            best_price_inr=flight_quotes[0].final_price_inr,
            max_savings_inr=flight_quotes[0].savings_vs_highest_inr,
            quotes=flight_quotes,
        ),
        PriceComparisonCategory(
            category="hotels",
            title="Hotel Stay",
            subtitle=f"{hotels[0].name} · {nights} nights",
            best_provider=hotel_quotes[0].provider,
            best_price_inr=hotel_quotes[0].final_price_inr,
            max_savings_inr=hotel_quotes[0].savings_vs_highest_inr,
            quotes=hotel_quotes,
        ),
        PriceComparisonCategory(
            category="cabs",
            title="Airport & Local Transfers",
            subtitle=f"{dest.name} transfers & sightseeing ({days} days)",
            best_provider=cab_quotes[0].provider,
            best_price_inr=cab_quotes[0].final_price_inr,
            max_savings_inr=cab_quotes[0].savings_vs_highest_inr,
            quotes=cab_quotes,
        ),
    ]

    total_savings = sum(cat.max_savings_inr for cat in categories)

    return PriceComparisonResponse(
        origin=origin.strip().title(),
        destination=dest.name,
        days=days,
        travelers=travelers,
        total_potential_savings_inr=total_savings,
        categories=categories,
    )


def _rank_quotes(quotes: list[ProviderQuote]) -> list[ProviderQuote]:
    for q in quotes:
        q.final_price_inr = max(
            0, q.base_price_inr + q.taxes_inr + q.convenience_fee_inr - q.discount_inr
        )
    highest = max((q.final_price_inr for q in quotes), default=0)
    for q in quotes:
        q.savings_vs_highest_inr = max(0, highest - q.final_price_inr)
    quotes.sort(key=lambda item: item.final_price_inr)
    if quotes:
        quotes[0].is_best_deal = True
    return quotes
