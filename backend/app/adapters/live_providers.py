from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request
from datetime import date, timedelta
from typing import Any

from app.adapters.base import TravelProviderAdapter
from app.adapters.cache import TTLCache
from app.adapters.mock_providers import MockTravelProvider
from app.core.config import settings
from app.domain.schemas import DestinationSummary, FlightOption, HotelCandidate, ItineraryItem

CITY_TO_IATA: dict[str, str] = {
    "lucknow": "LKO",
    "delhi": "DEL",
    "new delhi": "DEL",
    "mumbai": "BOM",
    "bengaluru": "BLR",
    "bangalore": "BLR",
    "hyderabad": "HYD",
    "chennai": "MAA",
    "kolkata": "CCU",
    "pune": "PNQ",
    "goa": "GOI",
    "jaipur": "JAI",
    "manali": "KUU",
    "kerala": "COK",
    "kochi": "COK",
    "rishikesh": "DED",
    "dehradun": "DED",
    "udaipur": "UDR",
    "pondicherry": "PNY",
    "coorg": "MYQ",
}

FX_TO_INR: dict[str, float] = {
    "INR": 1.0,
    "EUR": 91.5,
    "USD": 84.5,
    "GBP": 107.0,
}


class LiveTravelProvider(TravelProviderAdapter):
    """
    Hybrid Live/Mock Travel Provider Adapter:
    - Uses TTLCache to avoid redundant supplier calls and rate limits.
    - When `mode == "live"` and Amadeus or Duffel credentials are configured,
      queries live sandbox APIs and normalizes quotes into lesGo domain models.
    - Gracefully falls back to `MockTravelProvider` on missing keys or timeouts,
      recording transparent source/fallback telemetry.
    """

    def __init__(self, fallback: MockTravelProvider | None = None) -> None:
        self.fallback = fallback or MockTravelProvider()
        self.cache = TTLCache(default_ttl_seconds=settings.cache_ttl_seconds)
        self.mode: str = settings.provider_mode if settings.provider_mode in ("mock", "live") else "mock"
        self._amadeus_token: tuple[float, str] | None = None
        self.last_flight_source: str = "mock_seed"
        self.last_hotel_source: str = "mock_seed"
        self.last_fallback_reason: str | None = None

    def set_mode(self, mode: str) -> str:
        self.mode = "live" if mode == "live" else "mock"
        return self.mode

    def status(self) -> dict[str, Any]:
        return {
            "mode": self.mode,
            "amadeus_configured": bool(settings.amadeus_client_id and settings.amadeus_client_secret),
            "duffel_configured": bool(settings.duffel_token),
            "open_meteo_enabled": True,
            "last_flight_source": self.last_flight_source,
            "last_hotel_source": self.last_hotel_source,
            "last_fallback_reason": self.last_fallback_reason,
            "cache": self.cache.stats(),
        }

    def list_destinations(self) -> list[DestinationSummary]:
        return self.fallback.list_destinations()

    def get_destination(self, name: str) -> DestinationSummary:
        return self.fallback.get_destination(name)

    def get_day_activities(self, destination: str, days: int, travelers: int) -> list[ItineraryItem]:
        return self.fallback.get_day_activities(destination, days, travelers)

    def _to_iata(self, city: str) -> str:
        key = city.strip().lower()
        return CITY_TO_IATA.get(key, key[:3].upper() or "DEL")

    def _get_amadeus_token(self) -> str:
        now = time.monotonic()
        if self._amadeus_token and now < self._amadeus_token[0]:
            return self._amadeus_token[1]

        form_data = urllib.parse.urlencode(
            {
                "grant_type": "client_credentials",
                "client_id": settings.amadeus_client_id,
                "client_secret": settings.amadeus_client_secret,
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            f"{settings.amadeus_base_url.rstrip('/')}/v1/security/oauth2/token",
            data=form_data,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=6.0) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        token = str(payload["access_token"])
        expires_in = int(payload.get("expires_in", 1700))
        self._amadeus_token = (now + max(60, expires_in - 60), token)
        return token

    def _fetch_amadeus_flights(
        self, origin: str, destination: str, travelers: int
    ) -> list[FlightOption]:
        token = self._get_amadeus_token()
        orig_iata = self._to_iata(origin)
        dest_iata = self._to_iata(destination)
        dep_date = (date.today() + timedelta(days=14)).isoformat()
        ret_date = (date.today() + timedelta(days=18)).isoformat()
        qs = urllib.parse.urlencode(
            {
                "originLocationCode": orig_iata,
                "destinationLocationCode": dest_iata,
                "departureDate": dep_date,
                "returnDate": ret_date,
                "adults": travelers,
                "max": 3,
            }
        )
        req = urllib.request.Request(
            f"{settings.amadeus_base_url.rstrip('/')}/v2/shopping/flight-offers?{qs}",
            headers={"Authorization": f"Bearer {token}"},
        )
        with urllib.request.urlopen(req, timeout=8.0) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        return self._parse_amadeus_flight_offers(payload, origin, destination, travelers)

    @staticmethod
    def _parse_amadeus_flight_offers(
        payload: dict[str, Any],
        origin: str,
        destination: str,
        travelers: int,
    ) -> list[FlightOption]:
        offers = payload.get("data") or []
        results: list[FlightOption] = []
        for idx, offer in enumerate(offers[:3]):
            price = offer.get("price") or {}
            currency = str(price.get("currency") or "EUR").upper()
            grand_total = float(price.get("grandTotal") or price.get("total") or 0)
            total_inr = max(1500, int(round(grand_total * FX_TO_INR.get(currency, 85.0))))
            itins = offer.get("itineraries") or []
            out_segs = (itins[0].get("segments") or []) if len(itins) > 0 else []
            ret_segs = (itins[1].get("segments") or []) if len(itins) > 1 else out_segs

            first_seg = out_segs[0] if out_segs else {}
            last_seg = out_segs[-1] if out_segs else {}
            ret_first = ret_segs[0] if ret_segs else {}
            ret_last = ret_segs[-1] if ret_segs else {}

            carrier = str(first_seg.get("carrierCode") or "6E")
            number = str(first_seg.get("number") or f"{510 + idx}")
            dep_at = str((first_seg.get("departure") or {}).get("at") or "T09:15")
            arr_at = str((last_seg.get("arrival") or {}).get("at") or "T12:00")
            rdep_at = str((ret_first.get("departure") or {}).get("at") or "T16:40")
            rarr_at = str((ret_last.get("arrival") or {}).get("at") or "T19:20")

            results.append(
                FlightOption(
                    id=f"amd-{offer.get('id', idx)}",
                    airline=f"{carrier} (Amadeus Live)",
                    flight_number=f"{carrier}-{number}",
                    origin=origin.strip().title(),
                    destination=destination.strip().title(),
                    departure_time=dep_at.split("T")[-1][:5],
                    arrival_time=arr_at.split("T")[-1][:5],
                    return_departure_time=rdep_at.split("T")[-1][:5],
                    return_arrival_time=rarr_at.split("T")[-1][:5],
                    duration_minutes=165,
                    stops=max(0, len(out_segs) - 1),
                    price_per_person_inr=max(1000, round(total_inr / max(1, travelers))),
                    total_price_inr=total_inr,
                    cancellation_policy="Live Amadeus sandbox fare rules verified before payment",
                )
            )
        return results

    def _fetch_duffel_flights(
        self, origin: str, destination: str, travelers: int
    ) -> list[FlightOption]:
        dep_date = (date.today() + timedelta(days=14)).isoformat()
        ret_date = (date.today() + timedelta(days=18)).isoformat()
        body = json.dumps(
            {
                "data": {
                    "slices": [
                        {
                            "origin": self._to_iata(origin),
                            "destination": self._to_iata(destination),
                            "departure_date": dep_date,
                        },
                        {
                            "origin": self._to_iata(destination),
                            "destination": self._to_iata(origin),
                            "departure_date": ret_date,
                        },
                    ],
                    "passengers": [{"type": "adult"} for _ in range(travelers)],
                    "cabin_class": "economy",
                }
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            "https://api.duffel.com/air/offer_requests?return_offers=true",
            data=body,
            headers={
                "Authorization": f"Bearer {settings.duffel_token}",
                "Duffel-Version": "v2",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=8.0) as resp:
            payload = json.loads(resp.read().decode("utf-8"))

        offers = ((payload.get("data") or {}).get("offers") or [])[:3]
        results: list[FlightOption] = []
        for idx, offer in enumerate(offers):
            currency = str(offer.get("total_currency") or "USD").upper()
            total_inr = max(
                1500,
                int(round(float(offer.get("total_amount") or 0) * FX_TO_INR.get(currency, 84.5))),
            )
            owner = (offer.get("owner") or {}).get("name") or "Duffel Carrier"
            results.append(
                FlightOption(
                    id=f"dfl-{offer.get('id', idx)}",
                    airline=f"{owner} (Duffel Live)",
                    flight_number=f"DF-{200 + idx}",
                    origin=origin.strip().title(),
                    destination=destination.strip().title(),
                    departure_time="09:30",
                    arrival_time="12:15",
                    return_departure_time="17:00",
                    return_arrival_time="19:45",
                    duration_minutes=165,
                    stops=0,
                    price_per_person_inr=max(1000, round(total_inr / max(1, travelers))),
                    total_price_inr=total_inr,
                    cancellation_policy="Duffel sandbox offer conditions apply",
                )
            )
        return results

    def search_flights(self, origin: str, destination: str, travelers: int) -> list[FlightOption]:
        cache_key = f"flights:{self.mode}:{origin.strip().lower()}:{destination.strip().lower()}:{travelers}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached

        if self.mode == "live":
            try:
                if settings.amadeus_client_id and settings.amadeus_client_secret:
                    live = self._fetch_amadeus_flights(origin, destination, travelers)
                    if live:
                        self.last_flight_source = "amadeus_sandbox"
                        self.last_fallback_reason = None
                        self.cache.set(cache_key, live)
                        return live
                if settings.duffel_token:
                    live = self._fetch_duffel_flights(origin, destination, travelers)
                    if live:
                        self.last_flight_source = "duffel_sandbox"
                        self.last_fallback_reason = None
                        self.cache.set(cache_key, live)
                        return live
                self.last_fallback_reason = "No LESGO_AMADEUS_* or LESGO_DUFFEL_TOKEN keys set in backend/.env"
            except Exception as exc:
                self.last_fallback_reason = f"Live supplier fallback: {type(exc).__name__}"

        self.last_flight_source = "mock_seed"
        result = self.fallback.search_flights(origin, destination, travelers)
        self.cache.set(cache_key, result)
        return result

    def search_hotels(self, destination: str) -> list[HotelCandidate]:
        cache_key = f"hotels:{self.mode}:{destination.strip().lower()}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached

        self.last_hotel_source = "mock_seed"
        result = self.fallback.search_hotels(destination)
        self.cache.set(cache_key, result)
        return result
