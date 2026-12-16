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

