import os
import tempfile
import uuid

os.environ["LESGO_DB_PATH"] = os.path.join(
    tempfile.gettempdir(), f"lesgo-test-{uuid.uuid4().hex[:8]}.db"
)

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_and_destinations():
    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    dests = client.get("/api/v1/destinations")
    assert dests.status_code == 200
    names = [d["name"] for d in dests.json()]
    assert "Goa" in names


def test_goa_trip_plan_under_budget():
    res = client.post(
        "/api/v1/trips/plan",
        json={
            "origin": "Lucknow",
            "destination": "Goa",
            "days": 5,
            "travelers": 3,
            "budget_inr": 60000,
            "stay_preference": "beachside",
            "include_sightseeing": True,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["title"] == "Your Goa Trip"
    assert data["nights"] == 4
    assert data["budget"]["estimated_total_inr"] == 54200
    assert data["budget"]["remaining_inr"] == 5800
    assert data["budget"]["status"] == "under_budget"
    assert len(data["recommended_hotels"]) >= 3
    assert data["recommended_hotels"][0]["is_best_match"] is True


def test_weighted_hotel_scoring_responds_to_weights():
    # Prioritize affordability strongly
    budget_res = client.post(
        "/api/v1/hotels/score",
        json={
            "destination": "Goa",
            "nights": 4,
            "travelers": 3,
            "target_hotel_budget_inr": 10000,
            "stay_preference": "central",
            "weights": {
                "affordability": 80,
                "location": 5,
                "reviews": 10,
                "amenities": 5,
            },
        },
    )
    assert budget_res.status_code == 200
    top_budget = budget_res.json()["ranked_hotels"][0]

    # Prioritize amenities & reviews strongly
    luxury_res = client.post(
        "/api/v1/hotels/score",
        json={
            "destination": "Goa",
            "nights": 4,
            "travelers": 3,
            "target_hotel_budget_inr": 18000,
            "stay_preference": "luxury",
            "weights": {
                "affordability": 5,
                "location": 15,
                "reviews": 35,
                "amenities": 45,
            },
        },
    )
    assert luxury_res.status_code == 200
    top_luxury = luxury_res.json()["ranked_hotels"][0]

    assert top_budget["hotel"]["id"] != top_luxury["hotel"]["id"]
    assert top_luxury["hotel"]["stay_style"] == "luxury"


def test_dynamic_replanning_flight_delay_and_rain():
    plan = client.post(
        "/api/v1/trips/plan",
        json={
            "origin": "Lucknow",
            "destination": "Goa",
            "days": 5,
            "travelers": 3,
            "budget_inr": 60000,
        },
    ).json()

    delay_res = client.post(
        "/api/v1/trips/replan",
        json={
            "trip_plan": plan,
            "disruption_type": "flight_delay",
            "delay_hours": 3,
            "affected_day": 1,
        },
    )
    assert delay_res.status_code == 200
    delay_data = delay_res.json()
    assert delay_data["impact_level"] == "high"
    components = {a["component"] for a in delay_data["actions"]}
    assert {"flight", "transfer", "hotel", "itinerary"}.issubset(components)

    rain_res = client.post(
        "/api/v1/trips/replan",
        json={
            "trip_plan": plan,
            "disruption_type": "heavy_rain",
            "delay_hours": 2,
            "affected_day": 2,
        },
    )
    assert rain_res.status_code == 200
    rain_data = rain_res.json()
    assert len(rain_data["actions"]) >= 1
    assert any(item["status"] == "swapped" for item in rain_data["adjusted_itinerary"])


def test_cross_site_price_comparison():
    res = client.get(
        "/api/v1/prices/compare",
        params={"origin": "Lucknow", "destination": "Goa", "days": 5, "travelers": 3},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["destination"] == "Goa"
    assert data["total_potential_savings_inr"] > 0
    assert len(data["categories"]) == 3
    for cat in data["categories"]:
        quotes = cat["quotes"]
        assert quotes[0]["is_best_deal"] is True
        assert quotes[0]["final_price_inr"] <= quotes[-1]["final_price_inr"]


def test_trip_radar_websocket_room():
    with client.websocket_connect("/api/v1/ws/trips/test-trip-1/radar?destination=Goa") as ws:
        initial = ws.receive_json()
        assert initial["type"] == "state"
        assert initial["payload"]["destination"] == "Goa"
        assert len(initial["payload"]["members"]) >= 3

        # Drop a custom meetup pin
        ws.send_json({"type": "set_meetup", "label": "Fort Aguada Gate", "x": 36, "y": 76})
        updated = ws.receive_json()
        assert updated["type"] == "state"
        assert updated["payload"]["meetup_pin"]["label"] == "Fort Aguada Gate"

        # Toggle Ghost Mode
        ws.send_json({"type": "update_self", "ghost_mode": True})
        ghost_state = ws.receive_json()
        self_member = next(m for m in ghost_state["payload"]["members"] if m["is_self"])
        assert self_member["ghost_mode"] is True


def test_surprise_me_budget_discovery():
    res = client.post(
        "/api/v1/trips/surprise",
        json={
            "origin": "Lucknow",
            "budget_inr": 20000,
            "days": 4,
            "travelers": 1,
            "preferred_vibes": ["Adventure", "Budget"],
            "stay_preference": "central",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert len(data["matches"]) == 8
    assert data["affordable_count"] >= 2
    top = data["matches"][0]
    assert top["feasibility"] in ("comfortable", "tight")
    assert top["estimated_total_inr"] <= 20000


def test_group_trip_voting_and_debt_simplification():
    trip_id = "lsg-group-test"
    initial = client.get(f"/api/v1/trips/{trip_id}/group?destination=Goa").json()
    assert len(initial["members"]) == 3
    assert initial["consensus"]["safe_per_person_budget_inr"] == 20000
    assert sum(b["net_balance_inr"] for b in initial["balances"]) == 0
    assert len(initial["settlements"]) >= 1

    # Add a 4th friend with a tighter budget -> lowers safe per-person ceiling
    added = client.post(
        f"/api/v1/trips/{trip_id}/group/members?destination=Goa",
        json={
            "name": "Kabir",
            "max_budget_inr": 18000,
            "preferred_stay": "beachside",
            "preferred_vibes": ["Beach", "Cafes"],
            "upi_id": "kabir@okaxis",
        },
    ).json()
    assert len(added["members"]) == 4
    assert added["consensus"]["safe_per_person_budget_inr"] == 18000

    # Cast a vote on the 2nd hotel option
    second_hotel_poll_id = added["hotel_polls"][1]["id"]
    voted = client.post(
        f"/api/v1/trips/{trip_id}/group/vote?destination=Goa",
        json={"member_id": "you", "option_id": second_hotel_poll_id},
    ).json()
    poll = next(p for p in voted["hotel_polls"] if p["id"] == second_hotel_poll_id)
    assert "you" in poll["voter_ids"]

    # Add a new group dinner expense and verify net balances sum to zero
    with_exp = client.post(
        f"/api/v1/trips/{trip_id}/group/expenses?destination=Goa",
        json={
            "title": "Candolim Beach Shack Dinner",
            "category": "food",
            "amount_inr": 3600,
            "paid_by_member_id": "riya",
            "split_among_member_ids": [m["id"] for m in voted["members"]],
        },
    ).json()
    assert sum(b["net_balance_inr"] for b in with_exp["balances"]) == 0
    assert len(with_exp["settlements"]) <= len(with_exp["members"]) - 1


def test_trip_persistence_crud_and_shareable_lookup():
    created = client.post(
        "/api/v1/trips/plan",
        json={
            "origin": "Lucknow",
            "destination": "Udaipur",
            "days": 4,
            "travelers": 2,
            "budget_inr": 45000,
            "stay_preference": "central",
        },
    )
    assert created.status_code == 200
    plan = created.json()
    trip_id = plan["trip_id"]

    # Appears in saved trips list
    listed = client.get("/api/v1/trips")
    assert listed.status_code == 200
    assert any(item["trip_id"] == trip_id for item in listed.json())

    # Fetchable directly by shareable trip_id
    fetched = client.get(f"/api/v1/trips/{trip_id}")
    assert fetched.status_code == 200
    detail = fetched.json()
    assert detail["plan"]["destination"] == "Udaipur"
    assert detail["has_applied_replan"] is False

    # Update persisted plan (e.g., marking replan applied)
    updated_plan = {**plan, "title": "Udaipur Royal Weekend"}
    saved = client.put(
        f"/api/v1/trips/{trip_id}",
        json={"plan": updated_plan, "has_applied_replan": True},
    )
    assert saved.status_code == 200
    assert saved.json()["plan"]["title"] == "Udaipur Royal Weekend"
    assert saved.json()["has_applied_replan"] is True

    # Delete trip and verify 404
    deleted = client.delete(f"/api/v1/trips/{trip_id}")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
    assert client.get(f"/api/v1/trips/{trip_id}").status_code == 404


def test_weather_forecast_endpoint_and_gps_radar():
    res = client.get("/api/v1/weather", params={"destination": "Goa", "days": 5})
    assert res.status_code == 200
    data = res.json()
    assert data["destination"] == "Goa"
    assert len(data["days"]) == 5
    assert data["source"] in ("live_open_meteo", "fallback_seasonal")

    # Verify real GPS coordinates + Haversine recalculation on WebSocket radar
    with client.websocket_connect("/api/v1/ws/trips/gps-test-1/radar?destination=Rishikesh") as ws:
        initial = ws.receive_json()["payload"]
        assert initial["center_lat"] > 29.0
        assert all("lat" in lm and "lng" in lm for lm in initial["landmarks"])
        ws.send_json(
            {
                "type": "set_meetup",
                "label": "Triveni Ghat",
                "lat": 30.1033,
                "lng": 78.2994,
            }
        )
        updated = ws.receive_json()["payload"]
        assert updated["meetup_pin"]["label"] == "Triveni Ghat"
        assert updated["meetup_pin"]["lat"] == 30.1033


def test_booking_saga_happy_path_idempotency_and_rollback():
    plan = client.post(
        "/api/v1/trips/plan",
        json={
            "origin": "Lucknow",
            "destination": "Goa",
            "days": 5,
            "travelers": 3,
            "budget_inr": 60000,
        },
    ).json()
    trip_id = plan["trip_id"]

    # 1. Happy path checkout
    key1 = f"chk-{trip_id}-happy"
    first = client.post(
        f"/api/v1/trips/{trip_id}/bookings/checkout",
        json={"idempotency_key": key1, "simulate_failure": "none"},
    )
    assert first.status_code == 200
    b1 = first.json()
    assert b1["status"] == "confirmed"
    assert b1["idempotent_replay"] is False
    assert b1["flight_pnr"] and b1["hotel_confirmation"] and b1["payment_id"]

    # 2. Idempotency replay with same key returns identical booking_id & replay flag
    replay = client.post(
        f"/api/v1/trips/{trip_id}/bookings/checkout",
        json={"idempotency_key": key1, "simulate_failure": "none"},
    ).json()
    assert replay["booking_id"] == b1["booking_id"]
    assert replay["idempotent_replay"] is True

    # 3. Hotel sold out after payment -> full reverse-order Saga rollback!
    key2 = f"chk-{trip_id}-rollback"
    rb = client.post(
        f"/api/v1/trips/{trip_id}/bookings/checkout",
        json={"idempotency_key": key2, "simulate_failure": "hotel_sold_out_after_payment"},
    ).json()
    assert rb["status"] == "rolled_back"
    assert rb["refunded_inr"] == rb["total_payable_inr"]
    assert rb["refund_id"] is not None
    step_codes = [s["code"] for s in rb["steps"]]
    assert step_codes == [
        "HOLD_FLIGHT",
        "AUTHORIZE_PAYMENT",
        "RESERVE_HOTEL",
        "REFUND_PAYMENT",
        "VOID_FLIGHT_HOLD",
    ]

    # 4. Persisted booking history lists both attempts
    history = client.get(f"/api/v1/trips/{trip_id}/bookings").json()
    assert len(history) == 2


def test_provider_status_ttl_cache_and_amadeus_parser():
    from app.adapters.live_providers import LiveTravelProvider

    # Clear cache first and verify misses -> hits on repeat calls
    cleared = client.post("/api/v1/providers/cache/clear").json()
    assert cleared["cache"]["entries"] == 0

    client.post("/api/v1/trips/plan", json={"origin": "Lucknow", "destination": "Goa", "days": 5, "travelers": 3, "budget_inr": 60000})
    after_first = client.get("/api/v1/providers/status").json()
    assert after_first["cache"]["entries"] >= 2

    client.post("/api/v1/trips/plan", json={"origin": "Lucknow", "destination": "Goa", "days": 5, "travelers": 3, "budget_inr": 60000})
    after_second = client.get("/api/v1/providers/status").json()
    assert after_second["cache"]["hits"] > after_first["cache"]["hits"]

    # Toggle live mode and confirm graceful fallback when keys are unset
    live_status = client.post("/api/v1/providers/mode", json={"mode": "live"}).json()
    assert live_status["mode"] == "live"
    client.post("/api/v1/providers/cache/clear")
    fallback_trip = client.post("/api/v1/trips/plan", json={"origin": "Delhi", "destination": "Jaipur", "days": 4, "travelers": 2, "budget_inr": 35000})
    assert fallback_trip.status_code == 200
    client.post("/api/v1/providers/mode", json={"mode": "mock"})

    # Verify Amadeus flight offer response normalization
    sample_amadeus = {
        "data": [
            {
                "id": "1",
                "price": {"currency": "EUR", "grandTotal": "200.00"},
                "itineraries": [
                    {
                        "segments": [
                            {
                                "carrierCode": "6E",
                                "number": "215",
                                "departure": {"at": "2026-12-30T08:45:00"},
                                "arrival": {"at": "2026-12-30T11:20:00"},
                            }
                        ]
                    },
                    {
                        "segments": [
                            {
                                "carrierCode": "6E",
                                "number": "216",
                                "departure": {"at": "2027-01-03T17:10:00"},
                                "arrival": {"at": "2027-01-03T19:45:00"},
                            }
                        ]
                    },
                ],
            }
        ]
    }
    parsed = LiveTravelProvider._parse_amadeus_flight_offers(sample_amadeus, "Lucknow", "Goa", 2)
    assert len(parsed) == 1
    assert parsed[0].flight_number == "6E-215"
    assert parsed[0].departure_time == "08:45"
    assert parsed[0].total_price_inr == 18300


def test_ai_concierge_hinglish_planning_surprise_replan_and_approval_guard():
    # 1. Hinglish trip planning
    r1 = client.post(
        "/api/v1/concierge/chat",
        json={
            "message": "Mujhe Lucknow se Goa jaana hai, 5 din ke liye. Hum 3 friends hain, total budget ₹60,000 hai. Beach ke paas hotel chahiye."
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["detected_intent"] == "plan_trip"
    assert d1["created_plan"]["origin"] == "Lucknow"
    assert d1["created_plan"]["destination"] == "Goa"
    assert d1["created_plan"]["days"] == 5
    assert d1["created_plan"]["travelers"] == 3
    assert d1["created_plan"]["budget"]["total_budget_inr"] == 60000
    assert d1["created_plan"]["stay_preference"] == "beachside"
    assert d1["tool_calls"][0]["tool_name"] == "planner.create_trip_plan"
    trip_id = d1["created_plan"]["trip_id"]

    # 2. Hinglish Surprise Me discovery
    r2 = client.post(
        "/api/v1/concierge/chat",
        json={"message": "Mere paas ₹20,000 hain aur 4 din ki chhutti hai. Koi achhi trip plan karo."},
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["detected_intent"] == "surprise_me"
    assert d2["surprise_result"]["affordable_count"] >= 2

    # 3. Hinglish flight delay replanning on active trip
    r3 = client.post(
        "/api/v1/concierge/chat",
        json={"message": "Flight 3 ghante delay ho gayi, schedule adjust karo", "active_trip_id": trip_id},
    )
    assert r3.status_code == 200
    d3 = r3.json()
    assert d3["detected_intent"] == "replan_disruption"
    assert len(d3["replan_result"]["actions"]) >= 3

    # 4. Booking request must require explicit user approval (never auto-pay)
    r4 = client.post(
        "/api/v1/concierge/chat",
        json={"message": "Book this trip now", "active_trip_id": trip_id},
    )
    assert r4.status_code == 200
    d4 = r4.json()
    assert d4["detected_intent"] == "propose_booking"
    assert d4["requires_user_approval"] is True
    assert d4["tool_calls"][0]["status"] == "requires_approval"







