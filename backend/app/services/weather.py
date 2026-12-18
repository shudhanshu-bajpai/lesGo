from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request
from datetime import date, timedelta

from app.domain.schemas import DailyWeatherForecast, DestinationWeatherResponse

DESTINATION_COORDS: dict[str, tuple[float, float]] = {
    "goa": (15.5180, 73.7630),
    "jaipur": (26.9124, 75.7873),
    "manali": (32.2432, 77.1892),
    "kerala": (9.9658, 76.2421),
    "rishikesh": (30.1033, 78.2948),
    "udaipur": (24.5854, 73.7125),
    "pondicherry": (11.9416, 79.8083),
    "coorg": (12.4244, 75.7382),
}

# WMO weather interpretation codes -> human readable labels
WMO_LABELS: dict[int, str] = {
    0: "Clear Sky",
    1: "Mainly Clear",
    2: "Partly Cloudy",
    3: "Overcast",
    45: "Foggy",
    48: "Misty Fog",
    51: "Light Drizzle",
    53: "Moderate Drizzle",
    55: "Dense Drizzle",
    61: "Light Rain",
    63: "Moderate Rain",
    65: "Heavy Rain",
    80: "Rain Showers",
    81: "Heavy Showers",
    82: "Violent Showers",
    95: "Thunderstorm",
    96: "Storm & Hail",
    99: "Severe Storm",
}

CACHE_TTL_SECONDS = 900  # 15 minutes
_WEATHER_CACHE: dict[tuple[str, int], tuple[float, DestinationWeatherResponse]] = {}


def _wmo_to_label(code: int) -> str:
    return WMO_LABELS.get(code, "Rainy" if code >= 51 else "Partly Cloudy")


def _build_fallback_weather(destination: str, lat: float, lng: float, days: int) -> DestinationWeatherResponse:
    today = date.today()
    forecasts: list[DailyWeatherForecast] = []
    # Deterministic, realistic seasonal baseline when offline
    sample_codes = [1, 2, 61, 0, 2, 3, 63]
    sample_rain = [10, 20, 65, 5, 15, 30, 70]
    sample_precip = [0.0, 0.4, 6.2, 0.0, 0.2, 1.1, 8.4]

    for idx in range(days):
        d = today + timedelta(days=idx)
        code = sample_codes[idx % len(sample_codes)]
        rain_pct = sample_rain[idx % len(sample_rain)]
        precip = sample_precip[idx % len(sample_precip)]
        is_rain = rain_pct >= 50 or precip >= 3.0 or code >= 61
        base_temp = 12.0 if destination.lower() == "manali" else 24.0
        forecasts.append(
            DailyWeatherForecast(
                day=idx + 1,
                date=d.isoformat(),
                condition=_wmo_to_label(code),
                weather_code=code,
                temp_min_c=round(base_temp - 3 + (idx % 3), 1),
                temp_max_c=round(base_temp + 6 + (idx % 3), 1),
                rain_probability_pct=rain_pct,
                precipitation_mm=precip,
                is_rain_alert=is_rain,
            )
        )

    rain_days = [f.day for f in forecasts if f.is_rain_alert]
    rec = (
        f"Rain risk detected on Day {', '.join(map(str, rain_days))} — consider swapping outdoor activities."
        if rain_days
        else f"Clear skies ahead for {destination.title()} — outdoor itinerary looks great!"
    )
    return DestinationWeatherResponse(
        destination=destination.strip().title(),
        latitude=lat,
        longitude=lng,
        source="fallback_seasonal",
        rain_alert_days=rain_days,
        recommendation=rec,
        days=forecasts,
    )


def get_destination_weather(destination: str, days: int = 5) -> DestinationWeatherResponse:
    key = destination.strip().lower()
    lat, lng = DESTINATION_COORDS.get(key, DESTINATION_COORDS["goa"])
    clamped_days = max(2, min(10, days))
    cache_key = (key, clamped_days)

    now = time.monotonic()
    cached = _WEATHER_CACHE.get(cache_key)
    if cached and (now - cached[0]) < CACHE_TTL_SECONDS:
        return cached[1]

    params = urllib.parse.urlencode(
        {
            "latitude": lat,
            "longitude": lng,
            "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max",
            "forecast_days": clamped_days,
            "timezone": "auto",
        }
    )
    url = f"https://api.open-meteo.com/v1/forecast?{params}"

    try:
        req = urllib.request.Request(url, headers={"User-Agent": "lesGo-TravelOS/1.0"})
        with urllib.request.urlopen(req, timeout=4.0) as resp:
            payload = json.loads(resp.read().decode("utf-8"))

        daily = payload.get("daily") or {}
        dates = daily.get("time") or []
        codes = daily.get("weather_code") or []
        t_max = daily.get("temperature_2m_max") or []
        t_min = daily.get("temperature_2m_min") or []
        precip_sum = daily.get("precipitation_sum") or []
        rain_prob = daily.get("precipitation_probability_max") or []

        forecasts: list[DailyWeatherForecast] = []
        for idx in range(min(clamped_days, len(dates))):
            code = int(codes[idx]) if idx < len(codes) and codes[idx] is not None else 1
            prob = int(rain_prob[idx]) if idx < len(rain_prob) and rain_prob[idx] is not None else 0
            mm = round(float(precip_sum[idx]), 1) if idx < len(precip_sum) and precip_sum[idx] is not None else 0.0
            is_rain = prob >= 50 or mm >= 3.0 or code >= 61
            forecasts.append(
                DailyWeatherForecast(
                    day=idx + 1,
                    date=str(dates[idx]),
                    condition=_wmo_to_label(code),
                    weather_code=code,
                    temp_min_c=round(float(t_min[idx]), 1) if idx < len(t_min) else 20.0,
                    temp_max_c=round(float(t_max[idx]), 1) if idx < len(t_max) else 30.0,
                    rain_probability_pct=prob,
                    precipitation_mm=mm,
                    is_rain_alert=is_rain,
                )
            )

        if not forecasts:
            raise ValueError("Empty forecast from Open-Meteo")

        rain_days = [f.day for f in forecasts if f.is_rain_alert]
        rec = (
            f"Live rain alert on Day {', '.join(map(str, rain_days))} — click Auto-Replan to swap outdoor stops."
            if rain_days
            else f"Live Open-Meteo forecast looks clear for {destination.strip().title()}!"
        )
        result = DestinationWeatherResponse(
            destination=destination.strip().title(),
            latitude=lat,
            longitude=lng,
            source="live_open_meteo",
            rain_alert_days=rain_days,
            recommendation=rec,
            days=forecasts,
        )
    except Exception:
        result = _build_fallback_weather(destination, lat, lng, clamped_days)

    _WEATHER_CACHE[cache_key] = (now, result)
    return result
