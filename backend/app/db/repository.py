from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.domain.schemas import (
    BookingSagaRecord,
    GroupTripState,
    RadarState,
    SavedTripSummary,
    TripPlanResponse,
)

DEFAULT_DB_PATH = Path(__file__).resolve().parents[2] / "data" / "lesgo.db"


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class TripRepository:
    """
    SQLite-backed durable repository for lesGo trips, group workspaces, and radar rooms.
    Zero external DB setup required locally; can be swapped with PostgreSQL behind the
    same interface in Phase 2.
    """

    def __init__(self, db_path: str | Path | None = None) -> None:
        raw_path = db_path or os.getenv("LESGO_DB_PATH") or DEFAULT_DB_PATH
        self.db_path = Path(raw_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        needs_init = not self.db_path.exists() or self.db_path.stat().st_size == 0
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.db_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        if needs_init:
            self._create_tables(conn)
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            self._create_tables(conn)

    @staticmethod
    def _create_tables(conn: sqlite3.Connection) -> None:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS trips (
                trip_id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                origin TEXT NOT NULL,
                destination TEXT NOT NULL,
                days INTEGER NOT NULL,
                travelers INTEGER NOT NULL,
                budget_inr INTEGER NOT NULL,
                estimated_total_inr INTEGER NOT NULL,
                stay_preference TEXT NOT NULL,
                has_applied_replan INTEGER NOT NULL DEFAULT 0,
                plan_json TEXT NOT NULL,
                original_plan_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS group_states (
                trip_id TEXT PRIMARY KEY,
                destination TEXT NOT NULL,
                state_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS radar_states (
                trip_id TEXT PRIMARY KEY,
                destination TEXT NOT NULL,
                state_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS booking_sagas (
                booking_id TEXT PRIMARY KEY,
                trip_id TEXT NOT NULL,
                idempotency_key TEXT NOT NULL UNIQUE,
                status TEXT NOT NULL,
                record_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )

    # --- Trips ---
    def save_trip(
        self,
        plan: TripPlanResponse,
        *,
        original_plan: TripPlanResponse | None = None,
        has_applied_replan: bool = False,
    ) -> TripPlanResponse:
        now = _utc_now_iso()
        plan_json = plan.model_dump_json()

        with self._connect() as conn:
            existing = conn.execute(
                "SELECT created_at, original_plan_json FROM trips WHERE trip_id = ?",
                (plan.trip_id,),
            ).fetchone()
            created_at = existing["created_at"] if existing else now
            orig_json = (
                original_plan.model_dump_json()
                if original_plan is not None
                else (existing["original_plan_json"] if existing else plan_json)
            )
            conn.execute(
                """
                INSERT INTO trips (
                    trip_id, title, origin, destination, days, travelers,
                    budget_inr, estimated_total_inr, stay_preference,
                    has_applied_replan, plan_json, original_plan_json,
                    created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(trip_id) DO UPDATE SET
                    title = excluded.title,
                    origin = excluded.origin,
                    destination = excluded.destination,
                    days = excluded.days,
                    travelers = excluded.travelers,
                    budget_inr = excluded.budget_inr,
                    estimated_total_inr = excluded.estimated_total_inr,
                    stay_preference = excluded.stay_preference,
                    has_applied_replan = excluded.has_applied_replan,
                    plan_json = excluded.plan_json,
                    original_plan_json = excluded.original_plan_json,
                    updated_at = excluded.updated_at
                """,
                (
                    plan.trip_id,
                    plan.title,
                    plan.origin,
                    plan.destination,
                    plan.days,
                    plan.travelers,
                    plan.budget.total_budget_inr,
                    plan.budget.estimated_total_inr,
                    plan.stay_preference,
                    1 if has_applied_replan else 0,
                    plan_json,
                    orig_json,
                    created_at,
                    now,
                ),
            )
        return plan

    def list_trips(self, limit: int = 20) -> list[SavedTripSummary]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT trip_id, title, origin, destination, days, travelers,
                       budget_inr, estimated_total_inr, stay_preference,
                       has_applied_replan, created_at, updated_at
                FROM trips
                ORDER BY updated_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        return [
            SavedTripSummary(
                trip_id=row["trip_id"],
                title=row["title"],
                origin=row["origin"],
                destination=row["destination"],
                days=row["days"],
                travelers=row["travelers"],
                budget_inr=row["budget_inr"],
                estimated_total_inr=row["estimated_total_inr"],
                stay_preference=row["stay_preference"],
                has_applied_replan=bool(row["has_applied_replan"]),
                created_at=row["created_at"],
                updated_at=row["updated_at"],
            )
            for row in rows
        ]

    def get_trip_record(self, trip_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT plan_json, original_plan_json, has_applied_replan, created_at, updated_at
                FROM trips
                WHERE trip_id = ?
                """,
                (trip_id,),
            ).fetchone()
        if row is None:
            return None
        return {
            "plan": TripPlanResponse.model_validate_json(row["plan_json"]),
            "original_plan": TripPlanResponse.model_validate_json(row["original_plan_json"]),
            "has_applied_replan": bool(row["has_applied_replan"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    def delete_trip(self, trip_id: str) -> bool:
        with self._connect() as conn:
            conn.execute("DELETE FROM group_states WHERE trip_id = ?", (trip_id,))
            conn.execute("DELETE FROM radar_states WHERE trip_id = ?", (trip_id,))
            conn.execute("DELETE FROM booking_sagas WHERE trip_id = ?", (trip_id,))
            cur = conn.execute("DELETE FROM trips WHERE trip_id = ?", (trip_id,))
            return cur.rowcount > 0

    # --- Group States ---
    def get_group_state(self, trip_id: str) -> GroupTripState | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT state_json FROM group_states WHERE trip_id = ?", (trip_id,)
            ).fetchone()
        if row is None:
            return None
        return GroupTripState.model_validate_json(row["state_json"])

    def save_group_state(self, state: GroupTripState) -> GroupTripState:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO group_states (trip_id, destination, state_json, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(trip_id) DO UPDATE SET
                    destination = excluded.destination,
                    state_json = excluded.state_json,
                    updated_at = excluded.updated_at
                """,
                (state.trip_id, state.destination, state.model_dump_json(), _utc_now_iso()),
            )
        return state

    # --- Radar States ---
    def get_radar_state(self, trip_id: str) -> RadarState | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT state_json FROM radar_states WHERE trip_id = ?", (trip_id,)
            ).fetchone()
        if row is None:
            return None
        return RadarState.model_validate_json(row["state_json"])

    def save_radar_state(self, state: RadarState) -> RadarState:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO radar_states (trip_id, destination, state_json, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(trip_id) DO UPDATE SET
                    destination = excluded.destination,
                    state_json = excluded.state_json,
                    updated_at = excluded.updated_at
                """,
                (state.trip_id, state.destination, state.model_dump_json(), _utc_now_iso()),
            )
        return state

    # --- Booking Sagas ---
    def get_booking_by_idempotency_key(self, idempotency_key: str) -> BookingSagaRecord | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT record_json FROM booking_sagas WHERE idempotency_key = ?",
                (idempotency_key,),
            ).fetchone()
        if row is None:
            return None
        return BookingSagaRecord.model_validate_json(row["record_json"])

    def save_booking_saga(self, record: BookingSagaRecord) -> BookingSagaRecord:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO booking_sagas (booking_id, trip_id, idempotency_key, status, record_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(booking_id) DO UPDATE SET
                    status = excluded.status,
                    record_json = excluded.record_json
                """,
                (
                    record.booking_id,
                    record.trip_id,
                    record.idempotency_key,
                    record.status,
                    record.model_dump_json(),
                    record.created_at,
                ),
            )
        return record

    def list_bookings_for_trip(self, trip_id: str, limit: int = 15) -> list[BookingSagaRecord]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT record_json FROM booking_sagas
                WHERE trip_id = ?
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (trip_id, limit),
            ).fetchall()
        return [BookingSagaRecord.model_validate_json(r["record_json"]) for r in rows]


trip_repository = TripRepository()
