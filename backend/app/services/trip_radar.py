from __future__ import annotations

import math
from datetime import datetime, timezone

from fastapi import WebSocket

from app.db.repository import trip_repository
from app.domain.schemas import MeetupPin, RadarLandmark, RadarMember, RadarState


DESTINATION_RADAR_PRESETS: dict[str, dict] = {
    "goa": {
        "center": (15.5180, 73.7630),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Palm Crest Hotel", kind="hotel", x=48, y=52),
            RadarLandmark(id="lm-beach", name="Candolim Beach", kind="spot", x=28, y=46),
            RadarLandmark(id="lm-fort", name="Fort Aguada", kind="spot", x=36, y=76),
            RadarLandmark(id="lm-airport", name="GOI Airport Route", kind="airport", x=82, y=74),
            RadarLandmark(id="lm-cafe", name="Baga Shack Strip", kind="food", x=26, y=22),
        ],
    },
    "jaipur": {
        "center": (26.9124, 75.7873),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Haveli Alsisar", kind="hotel", x=50, y=54),
            RadarLandmark(id="lm-fort", name="Amber Fort", kind="spot", x=68, y=22),
            RadarLandmark(id="lm-mahal", name="Hawa Mahal", kind="spot", x=56, y=42),
            RadarLandmark(id="lm-airport", name="JAI Airport", kind="airport", x=74, y=82),
            RadarLandmark(id="lm-bazaar", name="Johari Bazaar", kind="food", x=42, y=48),
        ],
    },
    "manali": {
        "center": (32.2432, 77.1892),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Cedar Ridge Lodge", kind="hotel", x=46, y=54),
            RadarLandmark(id="lm-solang", name="Solang Valley", kind="spot", x=36, y=20),
            RadarLandmark(id="lm-mall", name="Mall Road", kind="food", x=56, y=62),
            RadarLandmark(id="lm-hadimba", name="Hadimba Temple", kind="spot", x=30, y=50),
            RadarLandmark(id="lm-bus", name="Volvo Stand", kind="airport", x=72, y=78),
        ],
    },
    "kerala": {
        "center": (9.9658, 76.2421),
        "landmarks": [
            RadarLandmark(id="lm-hotel", name="Lagoon Breeze", kind="hotel", x=46, y=52),
            RadarLandmark(id="lm-nets", name="Chinese Fishing Nets", kind="spot", x=26, y=34),
            RadarLandmark(id="lm-jew", name="Jew Town & Palace", kind="spot", x=58, y=68),
            RadarLandmark(id="lm-airport", name="COK Airport Route", kind="airport", x=80, y=26),
            RadarLandmark(id="lm-cafe", name="Princess St Cafes", kind="food", x=38, y=44),
        ],
    },
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S UTC")


def _distance_label(x1: float, y1: float, x2: float, y2: float) -> tuple[str, str]:
    # 1 radar unit ≈ 45 meters on local destination grid
    meters = int(math.hypot(x2 - x1, y2 - y1) * 45)
    if meters < 120:
        return "At meetup spot", "Arrived"
    if meters < 1000:
        mins = max(1, round(meters / 75))
        return f"{meters}m away", f"{mins} min walk"
    km = round(meters / 1000, 1)
    mins = max(3, round(km * 3.5))
    return f"{km} km away", f"{mins} min cab"


class TripRadarManager:
    """
    In-memory WebSocket room manager for live trip-scoped squad tracking.
    Phase 2 can back this with Redis Pub/Sub or Supabase Realtime for multi-instance scale.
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
        landmarks: list[RadarLandmark] = preset["landmarks"]
        meetup_landmark = landmarks[1] if len(landmarks) > 1 else landmarks[0]
        meetup = MeetupPin(
            label=meetup_landmark.name,
            x=meetup_landmark.x,
            y=meetup_landmark.y,
            set_by="You",
            updated_at=_now_iso(),
        )

        members = [
            self._build_member(
                member_id="you",
                name="You",
                initials="YO",
                color="#0d9488",
                x=48.0,
                y=52.0,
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
                x=29.0,
                y=45.0,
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
                status="In Cab",
                battery=41,
                is_self=False,
                meetup=meetup,
            ),
        ]

        state = RadarState(
            trip_id=trip_id,
            destination=destination.strip().title(),
            sharing_scope="Trip-scoped · Auto-expires after Day 5 checkout",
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
        status: str,
        battery: int,
        is_self: bool,
        meetup: MeetupPin,
        ghost_mode: bool = False,
    ) -> RadarMember:
        dist, eta = _distance_label(x, y, meetup.x, meetup.y)
        return RadarMember(
            id=member_id,
            name=name,
            initials=initials,
            color=color,
            x=round(x, 1),
            y=round(y, 1),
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
                member.x, member.y, state.meetup_pin.x, state.meetup_pin.y
            )
            member.distance_to_meetup = dist
            member.eta_label = eta
            member.last_seen = _now_iso()

    async def handle_event(self, trip_id: str, destination: str, event: dict) -> RadarState:
        state = self.get_or_create_room(trip_id, destination)
        ev_type = event.get("type")

        if ev_type == "simulate_step":
            # Smoothly nudge non-self squad members toward the active meetup pin
            for member in state.members:
                if member.is_self or member.ghost_mode:
                    continue
                dx = state.meetup_pin.x - member.x
                dy = state.meetup_pin.y - member.y
                step = 0.22
                if math.hypot(dx, dy) > 2.5:
                    member.x = round(max(8.0, min(92.0, member.x + dx * step)), 1)
                    member.y = round(max(8.0, min(92.0, member.y + dy * step)), 1)
                    member.status = "Heading to Meetup"
                else:
                    member.status = "At Meetup"
            self._recompute_distances(state)

        elif ev_type == "update_self":
            for member in state.members:
                if member.is_self:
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
            x = round(max(8.0, min(92.0, float(event.get("x", 50.0)))), 1)
            y = round(max(8.0, min(92.0, float(event.get("y", 50.0)))), 1)
            state.meetup_pin = MeetupPin(
                label=label,
                x=x,
                y=y,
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
