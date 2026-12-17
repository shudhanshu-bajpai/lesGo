from __future__ import annotations

from app.adapters.base import TravelProviderAdapter
from app.domain.schemas import DestinationSummary, FlightOption, HotelCandidate, ItineraryItem


DESTINATIONS: dict[str, DestinationSummary] = {
    "goa": DestinationSummary(
        code="GOI",
        name="Goa",
        region="West India · Coast",
        tagline="Beaches, forts, cafes, and water sports",
        ideal_days=5,
        vibe_tags=["Beach", "Nightlife", "Water Sports", "Cafes"],
        base_flight_per_person=8000,
        daily_food_per_person=480,
        daily_local_transport_group=1200,
    ),
    "jaipur": DestinationSummary(
        code="JAI",
        name="Jaipur",
        region="North India · Heritage",
        tagline="Royal forts, pink-city bazaars, and Rajasthani cuisine",
        ideal_days=4,
        vibe_tags=["Heritage", "Architecture", "Food", "Shopping"],
        base_flight_per_person=6200,
        daily_food_per_person=420,
        daily_local_transport_group=1000,
    ),
    "manali": DestinationSummary(
        code="KUU",
        name="Manali",
        region="North India · Mountains",
        tagline="Himalayan valleys, Solang adventures, and cozy cafes",
        ideal_days=5,
        vibe_tags=["Mountains", "Adventure", "Cafes", "Road Trip"],
        base_flight_per_person=7400,
        daily_food_per_person=450,
        daily_local_transport_group=1300,
    ),
    "kerala": DestinationSummary(
        code="COK",
        name="Kerala",
        region="South India · Backwaters",
        tagline="Alleppey houseboats, Munnar tea hills, and Fort Kochi",
        ideal_days=5,
        vibe_tags=["Backwaters", "Nature", "Relaxed", "Seafood"],
        base_flight_per_person=8500,
        daily_food_per_person=500,
        daily_local_transport_group=1400,
    ),
}

HOTELS_BY_DESTINATION: dict[str, list[HotelCandidate]] = {
    "goa": [
        HotelCandidate(
            id="goa-htl-b",
            name="Palm Crest Beachside Boutique",
            destination="Goa",
            area="Candolim Beach · 250m to shore",
            stay_style="beachside",
            price_per_night_inr=3000,
            distance_to_key_spot_km=0.25,
            distance_label="250m to Candolim Beach",
            guest_rating=4.6,
            review_count=640,
            amenities=["Pool", "Free Breakfast", "High-Speed Wi-Fi", "Airport Shuttle", "24h Check-in"],
            amenities_score=89.0,
            location_score=94.0,
            check_in_time="14:00",
            late_checkin_supported=True,
            free_cancellation_until="48h before check-in",
        ),
        HotelCandidate(
            id="goa-htl-c",
            name="Marazul Oceanfront Resort",
            destination="Goa",
            area="Baga-Calangute Belt · Sea View",
            stay_style="luxury",
            price_per_night_inr=4200,
            distance_to_key_spot_km=0.1,
            distance_label="Beachfront access",
            guest_rating=4.8,
            review_count=1120,
            amenities=["Infinity Pool", "Private Beach Cabana", "Spa", "Free Breakfast", "24h Concierge"],
            amenities_score=96.0,
            location_score=92.0,
            check_in_time="15:00",
            late_checkin_supported=True,
            free_cancellation_until="72h before check-in",
        ),
        HotelCandidate(
            id="goa-htl-a",
            name="Breezy Palms Budget Stay",
            destination="Goa",
            area="Calangute Market · 1.4km to beach",
            stay_style="central",
            price_per_night_inr=2300,
            distance_to_key_spot_km=1.4,
            distance_label="1.4km to Calangute Beach",
            guest_rating=4.1,
            review_count=310,
            amenities=["Wi-Fi", "AC", "Scooter Rental Desk"],
            amenities_score=64.0,
            location_score=74.0,
            check_in_time="13:00",
            late_checkin_supported=True,
            free_cancellation_until="24h before check-in",
        ),
        HotelCandidate(
            id="goa-htl-d",
            name="Anjuna Grove Quiet Villas",
            destination="Goa",
            area="Anjuna · Peaceful Coconut Grove",
            stay_style="quiet",
            price_per_night_inr=3500,
            distance_to_key_spot_km=0.9,
            distance_label="900m to Anjuna Cliffs",
            guest_rating=4.5,
            review_count=280,
            amenities=["Garden Pool", "Workspace Wi-Fi", "Cafe", "Free Parking"],
            amenities_score=82.0,
            location_score=80.0,
            check_in_time="14:00",
            late_checkin_supported=True,
            free_cancellation_until="48h before check-in",
        ),
    ],
    "jaipur": [
        HotelCandidate(
            id="jai-htl-1",
            name="Haveli Alsisar Courtyard",
            destination="Jaipur",
            area="MI Road · Central Heritage",
            stay_style="central",
            price_per_night_inr=2900,
            distance_to_key_spot_km=1.1,
            distance_label="1.1km to Hawa Mahal",
            guest_rating=4.6,
            review_count=510,
            amenities=["Rooftop Cafe", "Pool", "Free Breakfast", "Wi-Fi", "24h Desk"],
            amenities_score=88.0,
            location_score=93.0,
        ),
        HotelCandidate(
            id="jai-htl-2",
            name="Surya Vilas Royal Suites",
            destination="Jaipur",
            area="Civil Lines · Quiet Luxury",
            stay_style="luxury",
            price_per_night_inr=4500,
            distance_to_key_spot_km=2.8,
            distance_label="2.8km to Old City",
            guest_rating=4.8,
            review_count=890,
            amenities=["Heritage Pool", "Spa", "Fine Dining", "Free Breakfast", "Concierge"],
            amenities_score=95.0,
            location_score=82.0,
        ),
        HotelCandidate(
            id="jai-htl-3",
            name="Pink City Backpacker Inn",
            destination="Jaipur",
            area="Bani Park",
            stay_style="quiet",
            price_per_night_inr=1900,
            distance_to_key_spot_km=2.2,
            distance_label="2.2km to City Palace",
            guest_rating=4.2,
            review_count=290,
            amenities=["Wi-Fi", "AC", "Terrace Lounge"],
            amenities_score=67.0,
            location_score=78.0,
        ),
    ],
    "manali": [
        HotelCandidate(
            id="kuu-htl-1",
            name="Cedar Ridge Mountain Lodge",
            destination="Manali",
            area="Old Manali · Riverside",
            stay_style="quiet",
            price_per_night_inr=2800,
            distance_to_key_spot_km=0.6,
            distance_label="600m to Old Manali Cafes",
            guest_rating=4.7,
            review_count=430,
            amenities=["Heated Rooms", "Mountain Balcony", "Free Breakfast", "Bonfire", "Wi-Fi"],
            amenities_score=87.0,
            location_score=91.0,
        ),
        HotelCandidate(
            id="kuu-htl-2",
            name="Snowpeak Chalet Resort",
            destination="Manali",
            area="Log Huts Area",
            stay_style="luxury",
            price_per_night_inr=4400,
            distance_to_key_spot_km=1.4,
            distance_label="1.4km to Mall Road",
            guest_rating=4.8,
            review_count=720,
            amenities=["Heated Pool", "Spa", "Valley View", "Free Breakfast", "Shuttle"],
            amenities_score=95.0,
            location_score=85.0,
        ),
        HotelCandidate(
            id="kuu-htl-3",
            name="Mall Road Central Stay",
            destination="Manali",
            area="Mall Road",
            stay_style="central",
            price_per_night_inr=2100,
            distance_to_key_spot_km=0.3,
            distance_label="300m to Mall Road",
            guest_rating=4.1,
            review_count=260,
            amenities=["Wi-Fi", "Heater", "Travel Desk"],
            amenities_score=65.0,
            location_score=88.0,
        ),
    ],
    "kerala": [
        HotelCandidate(
            id="cok-htl-1",
            name="Lagoon Breeze Waterfront",
            destination="Kerala",
            area="Fort Kochi · Seafront",
            stay_style="beachside",
            price_per_night_inr=3100,
            distance_to_key_spot_km=0.4,
            distance_label="400m to Chinese Fishing Nets",
            guest_rating=4.6,
            review_count=540,
            amenities=["Pool", "Free Breakfast", "Ayurveda Desk", "Wi-Fi", "Airport Pickup"],
            amenities_score=88.0,
            location_score=93.0,
        ),
        HotelCandidate(
            id="cok-htl-2",
            name="Malabar Heritage Villa",
            destination="Kerala",
            area="Princess Street · Boutique",
            stay_style="luxury",
            price_per_night_inr=4600,
            distance_to_key_spot_km=0.5,
            distance_label="500m to Kochi Waterfront",
            guest_rating=4.8,
            review_count=770,
            amenities=["Courtyard Pool", "Spa", "Chef Breakfast", "Concierge", "Wi-Fi"],
            amenities_score=95.0,
            location_score=90.0,
        ),
        HotelCandidate(
            id="cok-htl-3",
            name="Backwater Nest Homestay",
            destination="Kerala",
            area="Vypin Side",
            stay_style="quiet",
            price_per_night_inr=2200,
            distance_to_key_spot_km=2.0,
            distance_label="2km to Ferry Terminal",
            guest_rating=4.3,
            review_count=195,
            amenities=["Wi-Fi", "Home Breakfast", "AC"],
            amenities_score=70.0,
            location_score=74.0,
        ),
    ],
}

ACTIVITIES_TEMPLATE: dict[str, list[dict]] = {
    "goa": [
        {"day": 1, "start": "16:30", "end": "18:30", "title": "Candolim Beach Sunset & Shack Dinner", "cat": "sightseeing", "loc": "Candolim Beach", "cost": 0, "outdoor": True, "notes": "Easy evening wind-down close to the hotel."},
        {"day": 2, "start": "09:30", "end": "13:00", "title": "North Goa Water Sports (Parasailing & Jet Ski)", "cat": "activity", "loc": "Calangute / Baga Water Zone", "cost": 2600, "outdoor": True, "notes": "Best sea conditions in the morning."},
        {"day": 2, "start": "15:30", "end": "18:30", "title": "Fort Aguada & Chapora Sunset Point", "cat": "sightseeing", "loc": "Sinquerim → Vagator", "cost": 400, "outdoor": True, "notes": "Route optimized to avoid cross-town traffic."},
        {"day": 3, "start": "10:00", "end": "14:00", "title": "Old Goa Churches & Fontainhas Heritage Walk", "cat": "sightseeing", "loc": "Panjim & Old Goa", "cost": 600, "outdoor": False, "notes": "Mostly shaded / indoor galleries & basilicas."},
        {"day": 3, "start": "17:00", "end": "20:00", "title": "Mandovi River Sunset Cruise", "cat": "activity", "loc": "Santa Monica Jetty, Panjim", "cost": 1400, "outdoor": True, "notes": "Pre-booked evening boarding."},
        {"day": 4, "start": "10:30", "end": "16:30", "title": "South Goa Hopping: Colva & Palolem Caves", "cat": "sightseeing", "loc": "South Goa", "cost": 0, "outdoor": True, "notes": "Full-day scenic cab loop."},
        {"day": 5, "start": "10:00", "end": "12:00", "title": "Souvenir Market & Coastal Cafe Brunch", "cat": "food", "loc": "Anjuna / Mapusa", "cost": 0, "outdoor": False, "notes": "Buffer time before airport transfer."},
    ],
    "jaipur": [
        {"day": 1, "start": "16:30", "end": "18:30", "title": "Hawa Mahal Facade & Johari Bazaar Walk", "cat": "sightseeing", "loc": "Old City", "cost": 300, "outdoor": True, "notes": "Golden hour photo stop."},
        {"day": 2, "start": "09:00", "end": "13:00", "title": "Amber Fort & Panna Meena Ka Kund", "cat": "sightseeing", "loc": "Amer", "cost": 1200, "outdoor": True, "notes": "Beat the midday heat by starting early."},
        {"day": 2, "start": "15:30", "end": "18:00", "title": "Nahargarh Fort Sunset Viewpoint", "cat": "sightseeing", "loc": "Aravalli Ridge", "cost": 500, "outdoor": True, "notes": "Panoramic city view."},
        {"day": 3, "start": "10:00", "end": "13:30", "title": "City Palace & Jantar Mantar Observatory", "cat": "sightseeing", "loc": "Central Jaipur", "cost": 1500, "outdoor": False, "notes": "Audio guide included."},
        {"day": 4, "start": "10:00", "end": "12:30", "title": "Albert Hall Museum & Handicraft Shopping", "cat": "activity", "loc": "Ram Niwas Garden", "cost": 500, "outdoor": False, "notes": "Indoor museum before departure."},
    ],
    "manali": [
        {"day": 1, "start": "16:00", "end": "18:30", "title": "Old Manali Cafe Trail & Manu Temple", "cat": "sightseeing", "loc": "Old Manali", "cost": 0, "outdoor": True, "notes": "Acclimatization stroll."},
        {"day": 2, "start": "09:00", "end": "15:00", "title": "Solang Valley Paragliding & Ropeway", "cat": "activity", "loc": "Solang Valley", "cost": 3200, "outdoor": True, "notes": "Weather-dependent mountain activities."},
        {"day": 3, "start": "09:30", "end": "14:30", "title": "Atal Tunnel & Sissu Waterfall Drive", "cat": "sightseeing", "loc": "Lahaul Valley", "cost": 1200, "outdoor": True, "notes": "Scenic mountain pass."},
        {"day": 4, "start": "11:00", "end": "15:00", "title": "Hadimba Temple & Vashisht Hot Springs", "cat": "sightseeing", "loc": "Manali", "cost": 400, "outdoor": False, "notes": "Relaxed cedar-forest loop."},
        {"day": 5, "start": "10:00", "end": "12:00", "title": "Mall Road Woollens & Tibetan Market", "cat": "activity", "loc": "Mall Road", "cost": 0, "outdoor": False, "notes": "Easy shopping before checkout."},
    ],
    "kerala": [
        {"day": 1, "start": "16:30", "end": "18:30", "title": "Fort Kochi Waterfront & Chinese Fishing Nets", "cat": "sightseeing", "loc": "Fort Kochi", "cost": 0, "outdoor": True, "notes": "Sunset walk along the promenade."},
        {"day": 2, "start": "09:30", "end": "16:00", "title": "Alleppey Backwater Day Cruise", "cat": "activity", "loc": "Alleppey", "cost": 3500, "outdoor": True, "notes": "Includes traditional Kerala lunch."},
        {"day": 3, "start": "10:00", "end": "14:00", "title": "Jew Town, Mattancherry Palace & Spice Market", "cat": "sightseeing", "loc": "Mattancherry", "cost": 600, "outdoor": False, "notes": "Indoor heritage circuit."},
        {"day": 4, "start": "09:00", "end": "17:00", "title": "Athirappilly Waterfalls & Tea Garden Drive", "cat": "sightseeing", "loc": "Thrissur Route", "cost": 900, "outdoor": True, "notes": "Full-day nature trip."},
        {"day": 5, "start": "10:00", "end": "12:00", "title": "Kochi Art Cafes & Spice Souvenirs", "cat": "food", "loc": "Princess Street", "cost": 0, "outdoor": False, "notes": "Before airport cab."},
    ],
}


class MockTravelProvider(TravelProviderAdapter):
    def list_destinations(self) -> list[DestinationSummary]:
        return list(DESTINATIONS.values())

    def get_destination(self, name: str) -> DestinationSummary:
        key = name.strip().lower()
        if key in DESTINATIONS:
            return DESTINATIONS[key]
        # Graceful fallback for custom destination names
        return DestinationSummary(
            code=key[:3].upper() or "DST",
            name=name.strip().title(),
            region="Custom Destination",
            tagline="Curated lesGo multi-day journey",
            ideal_days=4,
            vibe_tags=["Sightseeing", "Local Food", "Explore"],
            base_flight_per_person=7800,
            daily_food_per_person=480,
            daily_local_transport_group=1200,
        )

    def search_flights(self, origin: str, destination: str, travelers: int) -> list[FlightOption]:
        dest = self.get_destination(destination)
        per_person = dest.base_flight_per_person
        return [
            FlightOption(
                id=f"flt-{dest.code.lower()}-6e",
                airline="IndiGo",
                flight_number="6E-514",
                origin=origin.strip().title(),
                destination=dest.name,
                departure_time="09:15",
                arrival_time="11:55",
                return_departure_time="16:40",
                return_arrival_time="19:20",
                duration_minutes=160,
                stops=0,
                price_per_person_inr=per_person,
                total_price_inr=per_person * travelers,
                cancellation_policy="Free date change up to 24h before departure; ₹3,000 cancellation fee",
            ),
            FlightOption(
                id=f"flt-{dest.code.lower()}-ai",
                airline="Air India Express",
                flight_number="IX-289",
                origin=origin.strip().title(),
                destination=dest.name,
                departure_time="13:30",
                arrival_time="16:20",
                return_departure_time="19:15",
                return_arrival_time="22:05",
                duration_minutes=170,
                stops=0,
                price_per_person_inr=per_person + 650,
                total_price_inr=(per_person + 650) * travelers,
                cancellation_policy="Flexible refund up to 48h prior",
            ),
        ]

    def search_hotels(self, destination: str) -> list[HotelCandidate]:
        key = destination.strip().lower()
        if key in HOTELS_BY_DESTINATION:
            return HOTELS_BY_DESTINATION[key]
        return HOTELS_BY_DESTINATION["goa"]

    def get_day_activities(self, destination: str, days: int, travelers: int) -> list[ItineraryItem]:
        key = destination.strip().lower()
        raw_items = ACTIVITIES_TEMPLATE.get(key, ACTIVITIES_TEMPLATE["goa"])
        items: list[ItineraryItem] = []
        for idx, raw in enumerate(raw_items):
            if raw["day"] > days:
                continue
            items.append(
                ItineraryItem(
                    id=f"act-{raw['day']}-{idx}",
                    day=raw["day"],
                    start_time=raw["start"],
                    end_time=raw["end"],
                    title=raw["title"],
                    category=raw["cat"],
                    location=raw["loc"],
                    estimated_cost_inr=raw["cost"],
                    is_outdoor=raw["outdoor"],
                    status="scheduled",
                    notes=raw["notes"],
                )
            )
        return items
