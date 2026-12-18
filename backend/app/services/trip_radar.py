from __future__ import annotations

import math
from datetime import datetime, timezone

from fastapi import WebSocket

from app.db.repository import trip_repository
from app.domain.schemas import MeetupPin, RadarLandmark, RadarMember, RadarState


DESTINATION_RADAR_PRESETS: dict[str, dict] = {
    "goa": {
        "center": (15.5150, 73.7700),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Palm Crest Hotel", kind="hotel", x=48, y=52, lat=15.5186, lng=73.7652),
            RadarLandmark(id="lm-beach", name="Candolim Beach", kind="spot", x=28, y=46, lat=15.5180, lng=73.7618),
            RadarLandmark(id="lm-fort", name="Fort Aguada", kind="spot", x=36, y=76, lat=15.4926, lng=73.7737),
            RadarLandmark(id="lm-airport", name="GOI Airport Route", kind="airport", x=82, y=74, lat=15.4750, lng=73.8160),
            RadarLandmark(id="lm-cafe", name="Baga Shack Strip", kind="food", x=26, y=22, lat=15.5553, lng=73.7517),
        ],
    },
    "jaipur": {
        "center": (26.9239, 75.8267),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Haveli Alsisar", kind="hotel", x=50, y=54, lat=26.9221, lng=75.8058),
            RadarLandmark(id="lm-fort", name="Amber Fort", kind="spot", x=68, y=22, lat=26.9855, lng=75.8513),
            RadarLandmark(id="lm-mahal", name="Hawa Mahal", kind="spot", x=56, y=42, lat=26.9239, lng=75.8267),
            RadarLandmark(id="lm-airport", name="JAI Airport", kind="airport", x=74, y=82, lat=26.8242, lng=75.8122),
            RadarLandmark(id="lm-bazaar", name="Johari Bazaar", kind="food", x=42, y=48, lat=26.9196, lng=75.8242),
        ],
    },
    "manali": {
        "center": (32.2432, 77.1892),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Cedar Ridge Lodge", kind="hotel", x=46, y=54, lat=32.2535, lng=77.1822),
            RadarLandmark(id="lm-solang", name="Solang Valley", kind="spot", x=36, y=20, lat=32.3161, lng=77.1573),
            RadarLandmark(id="lm-mall", name="Mall Road", kind="food", x=56, y=62, lat=32.2432, lng=77.1892),
            RadarLandmark(id="lm-hadimba", name="Hadimba Temple", kind="spot", x=30, y=50, lat=32.2484, lng=77.1806),
            RadarLandmark(id="lm-bus", name="Volvo Stand", kind="airport", x=72, y=78, lat=32.2358, lng=77.1898),
        ],
    },
    "kerala": {
        "center": (9.9658, 76.2421),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Lagoon Breeze", kind="hotel", x=46, y=52, lat=9.9665, lng=76.2429),
            RadarLandmark(id="lm-nets", name="Chinese Fishing Nets", kind="spot", x=26, y=34, lat=9.9690, lng=76.2414),
            RadarLandmark(id="lm-jew", name="Jew Town & Palace", kind="spot", x=58, y=68, lat=9.9577, lng=76.2597),
            RadarLandmark(id="lm-airport", name="Ernakulam Ferry", kind="airport", x=80, y=26, lat=9.9742, lng=76.2775),
            RadarLandmark(id="lm-cafe", name="Princess St Cafes", kind="food", x=38, y=44, lat=9.9648, lng=76.2408),
        ],
    },
    "rishikesh": {
        "center": (30.1250, 78.3230),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Ganga Kinare Stay", kind="hotel", x=48, y=52, lat=30.1282, lng=78.3256),
            RadarLandmark(id="lm-jhula", name="Lakshman Jhula", kind="spot", x=38, y=38, lat=30.1264, lng=78.3292),
            RadarLandmark(id="lm-ghat", name="Triveni Ghat", kind="spot", x=42, y=76, lat=30.1033, lng=78.2994),
            RadarLandmark(id="lm-ashram", name="Beatles Ashram", kind="spot", x=62, y=58, lat=30.1112, lng=78.3165),
            RadarLandmark(id="lm-cafe", name="Tapovan Cafe Street", kind="food", x=34, y=28, lat=30.1304, lng=78.3220),
        ],
    },
    "udaipur": {
        "center": (24.5764, 73.6835),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Jagat Niwas Haveli", kind="hotel", x=48, y=50, lat=24.5784, lng=73.6819),
            RadarLandmark(id="lm-lake", name="Lake Pichola Jetty", kind="spot", x=40, y=60, lat=24.5720, lng=73.6790),
            RadarLandmark(id="lm-palace", name="City Palace", kind="spot", x=55, y=54, lat=24.5764, lng=73.6835),
            RadarLandmark(id="lm-fatah", name="Fateh Sagar Lake", kind="spot", x=46, y=24, lat=24.5990, lng=73.6740),
            RadarLandmark(id="lm-ghat", name="Ambrai Ghat", kind="food", x=36, y=50, lat=24.5778, lng=73.6795),
        ],
    },
    "pondicherry": {
        "center": (11.9340, 79.8350),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Villa Shanti", kind="hotel", x=48, y=50, lat=11.9333, lng=79.8339),
            RadarLandmark(id="lm-beach", name="Rock Beach Promenade", kind="spot", x=66, y=50, lat=11.9338, lng=79.8368),
            RadarLandmark(id="lm-auro", name="Auroville Visitor Ctr", kind="spot", x=38, y=20, lat=12.0069, lng=79.8105),
            RadarLandmark(id="lm-boat", name="Chunnambar Boat House", kind="spot", x=34, y=82, lat=11.8832, lng=79.8056),
            RadarLandmark(id="lm-cafe", name="White Town Bakeries", kind="food", x=54, y=42, lat=11.9355, lng=79.8342),
        ],
    },
    "coorg": {
        "center": (12.4244, 75.7382),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Arabica Mist Cottage", kind="hotel", x=48, y=52, lat=12.4265, lng=75.7355),
            RadarLandmark(id="lm-seat", name="Raja's Seat", kind="spot", x=42, y=62, lat=12.4146, lng=75.7366),
            RadarLandmark(id="lm-falls", name="Abbey Falls", kind="spot", x=38, y=26, lat=12.4573, lng=75.7168),
            RadarLandmark(id="lm-fort", name="Madikeri Fort", kind="spot", x=52, y=54, lat=12.4210, lng=75.7397),
            RadarLandmark(id="lm-mkt", name="Madikeri Spice Market", kind="food", x=56, y=48, lat=12.4244, lng=75.7412),
        ],
    },
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S UTC")


def haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> int:
    """Real great-circle distance in meters between two WGS84 coordinates."""
    r = 6_371_000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return int(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)))


def _distance_label(lat1: float, lng1: float, lat2: float, lng2: float) -> tuple[str, str]:
    meters = haversine_meters(lat1, lng1, lat2, lng2)
    if meters < 120:
        return "At meetup spot", "Arrived"
    if meters < 1000:
        mins = max(1, round(meters / 75))
        return f"{meters}m away", f"{mins} min walk"
    km = round(meters / 1000, 1)
    mins = max(3, round(km * 2.8))
    return f"{km} km away", f"{mins} min cab"


class TripRadarManager:
    """
    SQLite-persisted WebSocket room manager for live trip-scoped squad tracking
    using real WGS84 coordinates and Haversine ETA calculations.
    """

    def __init__(self) -> None:
        self._rooms: dict[str, RadarState] = {}
        self._connections: dict[str, set[WebSocket]] = {}

    def get_or_create_room(self, trip_id: str, destination: str = "Goa") -> RadarState:
        if trip_id in self._rooms:
            return self._rooms[trip_id]

        persisted = trip_repository.get_radar_state(trip_id)
        if persisted is not None:
            self._rooms[trip_id] = persisted
            return persisted

        preset = DESTINATION_RADAR_PRESETS.get(
            destination.strip().lower(), DESTINATION_RADAR_PRESETS["goa"]
        )
        center_lat, center_lng = preset["center"]
        landmarks: list[RadarLandmark] = preset["landmarks"]
        hotel_lm = landmarks[0]
        meetup_lm = landmarks[1] if len(landmarks) > 1 else landmarks[0]
        meetup = MeetupPin(
            label=meetup_lm.name,
            x=meetup_lm.x,
            y=meetup_lm.y,
            lat=meetup_lm.lat,
            lng=meetup_lm.lng,
            set_by="You",
            updated_at=_now_iso(),
        )

        members = [
            self._build_member(
                member_id="you",
                name="You",
                initials="YO",
                color="#0d9488",
                x=hotel_lm.x,
                y=hotel_lm.y,
                lat=hotel_lm.lat,
                lng=hotel_lm.lng,
                status="At Hotel",
                battery=88,
                is_self=True,
                meetup=meetup,
            ),
            self._build_member(
                member_id="aarav",
                name="Aarav",
                initials="AA",
                color="#0284c7",
                x=33.0,
                y=49.0,
                lat=meetup_lm.lat + 0.0065,
                lng=meetup_lm.lng + 0.0055,
                status="En Route",
                battery=74,
                is_self=False,
                meetup=meetup,
            ),
            self._build_member(
                member_id="riya",
                name="Riya",
                initials="RI",
                color="#7c3aed",
                x=meetup_lm.x + 1.0,
                y=meetup_lm.y - 1.0,
                lat=meetup_lm.lat + 0.0005,
                lng=meetup_lm.lng - 0.0004,
                status="At Meetup",
                battery=62,
                is_self=False,
                meetup=meetup,
            ),
            self._build_member(
                member_id="kabir",
                name="Kabir",
                initials="KA",
                color="#d97706",
                x=66.0,
                y=64.0,
                lat=center_lat - 0.0180,
                lng=center_lng + 0.0220,
                status="In Cab",
                battery=41,
                is_self=False,
                meetup=meetup,
            ),
        ]

        state = RadarState(
            trip_id=trip_id,
            destination=destination.strip().title(),
            center_lat=center_lat,
            center_lng=center_lng,
            sharing_scope="Trip-scoped · Auto-expires after checkout",
            landmarks=landmarks,
            meetup_pin=meetup,
            members=members,
        )
        self._rooms[trip_id] = state
        trip_repository.save_radar_state(state)
        return state

    def _build_member(
        self,
        member_id: str,
        name: str,
        initials: str,
        color: str,
        x: float,
        y: float,
        lat: float,
        lng: float,
        status: str,
        battery: int,
        is_self: bool,
        meetup: MeetupPin,
        ghost_mode: bool = False,
    ) -> RadarMember:
        dist, eta = _distance_label(lat, lng, meetup.lat, meetup.lng)
        return RadarMember(
            id=member_id,
            name=name,
            initials=initials,
            color=color,
            x=round(x, 1),
            y=round(y, 1),
            lat=round(lat, 5),
            lng=round(lng, 5),
            status="Hidden (Ghost Mode)" if ghost_mode else status,
            battery_percent=battery,
            distance_to_meetup=dist,
            eta_label=eta,
            ghost_mode=ghost_mode,
            is_self=is_self,
            last_seen=_now_iso(),
        )

    async def connect(self, trip_id: str, destination: str, websocket: WebSocket) -> RadarState:
        await websocket.accept()
        self._connections.setdefault(trip_id, set()).add(websocket)
        state = self.get_or_create_room(trip_id, destination)
        await websocket.send_json({"type": "state", "payload": state.model_dump()})
        return state

    def disconnect(self, trip_id: str, websocket: WebSocket) -> None:
        if trip_id in self._connections:
            self._connections[trip_id].discard(websocket)

    async def broadcast(self, trip_id: str, message: dict) -> None:
        conns = list(self._connections.get(trip_id, set()))
        dead: list[WebSocket] = []
        for ws in conns:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(trip_id, ws)

    def _recompute_distances(self, state: RadarState) -> None:
        for member in state.members:
            dist, eta = _distance_label(
                member.lat, member.lng, state.meetup_pin.lat, state.meetup_pin.lng
            )
            member.distance_to_meetup = dist
            member.eta_label = eta
            member.last_seen = _now_iso()

    async def handle_event(self, trip_id: str, destination: str, event: dict) -> RadarState:
        state = self.get_or_create_room(trip_id, destination)
        ev_type = event.get("type")

        if ev_type == "simulate_step":
            for member in state.members:
                if member.is_self or member.ghost_mode:
                    continue
                dlat = state.meetup_pin.lat - member.lat
                dlng = state.meetup_pin.lng - member.lng
                meters = haversine_meters(
                    member.lat, member.lng, state.meetup_pin.lat, state.meetup_pin.lng
                )
                step = 0.24
                if meters > 120:
                    member.lat = round(member.lat + dlat * step, 5)
                    member.lng = round(member.lng + dlng * step, 5)
                    member.x = round(max(8.0, min(92.0, member.x + (state.meetup_pin.x - member.x) * step)), 1)
                    member.y = round(max(8.0, min(92.0, member.y + (state.meetup_pin.y - member.y) * step)), 1)
                    member.status = "Heading to Meetup"
                else:
                    member.status = "At Meetup"
            self._recompute_distances(state)

        elif ev_type == "update_self":
            for member in state.members:
                if member.is_self:
                    if "lat" in event and "lng" in event:
                        member.lat = round(float(event["lat"]), 5)
                        member.lng = round(float(event["lng"]), 5)
                    if "x" in event and "y" in event:
                        member.x = round(max(6.0, min(94.0, float(event["x"]))), 1)
                        member.y = round(max(6.0, min(94.0, float(event["y"]))), 1)
                    if "status" in event:
                        member.status = str(event["status"])[:40]
                    if "ghost_mode" in event:
                        member.ghost_mode = bool(event["ghost_mode"])
                        if member.ghost_mode:
                            member.status = "Hidden (Ghost Mode)"
                        elif member.status == "Hidden (Ghost Mode)":
                            member.status = "Sharing Live"
            self._recompute_distances(state)

        elif ev_type == "set_meetup":
            label = str(event.get("label", "Custom Meetup Pin"))[:48]
            x = round(max(8.0, min(92.0, float(event.get("x", state.meetup_pin.x)))), 1)
            y = round(max(8.0, min(92.0, float(event.get("y", state.meetup_pin.y)))), 1)
            lat = round(float(event.get("lat", state.meetup_pin.lat)), 5)
            lng = round(float(event.get("lng", state.meetup_pin.lng)), 5)
            state.meetup_pin = MeetupPin(
                label=label,
                x=x,
                y=y,
                lat=lat,
                lng=lng,
                set_by="You",
                updated_at=_now_iso(),
            )
            self._recompute_distances(state)

        elif ev_type == "ping":
            target_id = event.get("member_id")
            target = next((m for m in state.members if m.id == target_id), None)
            if target:
                await self.broadcast(
                    trip_id,
                    {
                        "type": "ping_ack",
                        "payload": {
                            "member_name": target.name,
                            "message": f"Pinged {target.name} — {target.status} ({target.eta_label})",
                        },
                    },
                )

        trip_repository.save_radar_state(state)
        await self.broadcast(trip_id, {"type": "state", "payload": state.model_dump()})
        return state

    def evict_cache(self, trip_id: str) -> None:
        self._rooms.pop(trip_id, None)


radar_manager = TripRadarManager()
