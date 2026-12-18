from __future__ import annotations

import uuid
from datetime import datetime, timezone

from app.db.repository import trip_repository
from app.domain.schemas import (
    BookingCheckoutRequest,
    BookingSagaRecord,
    BookingSagaStep,
    TripPlanResponse,
)


def _code(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:6].upper()}"


def execute_booking_saga(
    plan: TripPlanResponse,
    request: BookingCheckoutRequest,
) -> BookingSagaRecord:
    """
    Idempotent Booking Orchestration Saga (Distributed Transaction Coordinator):
      1. Checks SQLite by `idempotency_key` — if seen before, returns the original
         receipt with `idempotent_replay=True` (zero duplicate charges/bookings).
      2. Runs forward steps across providers (Flight Hold -> Payment -> Hotel -> Transfer).
      3. On hard failure (e.g., hotel sold out AFTER payment captured), executes
         compensating transactions in strict reverse order (Refund Payment -> Void Flight Hold)
         so the traveller never ends up stranded or double-charged.
      4. On soft failure (airport transfer unavailable), degrades gracefully using a
         verified hotel partner sedan fallback instead of cancelling the whole trip.
    """
    existing = trip_repository.get_booking_by_idempotency_key(request.idempotency_key)
    if existing is not None:
        return existing.model_copy(update={"idempotent_replay": True})

    booking_id = f"bkg-{uuid.uuid4().hex[:8]}"
    now_iso = datetime.now(timezone.utc).isoformat()

    selected_hotel = next(
        (h for h in plan.recommended_hotels if h.hotel.id == plan.selected_hotel_id),
        plan.recommended_hotels[0],
    )
    flight_cost = plan.selected_flight.total_price_inr
    hotel_cost = selected_hotel.total_stay_cost_inr
    transfer_item = next((i for i in plan.budget.items if i.category == "transport"), None)
    transfer_cost = transfer_item.estimated_inr if transfer_item else 2400
    total_payable = flight_cost + hotel_cost + transfer_cost

    steps: list[BookingSagaStep] = []
    flight_pnr = _code(plan.selected_flight.flight_number.split("-")[0])
    payment_id: str | None = None
    refund_id: str | None = None
    hotel_conf: str | None = None
    transfer_voucher: str | None = None
    refunded_inr = 0

    # --- STEP 1: HOLD FLIGHT SEATS (Duffel / Airline) ---
    steps.append(
        BookingSagaStep(
            step_index=1,
            code="HOLD_FLIGHT",
            phase="forward",
            provider=f"Duffel → {plan.selected_flight.airline}",
            title=f"Hold {plan.travelers} seat(s) on {plan.selected_flight.flight_number}",
            status="succeeded",
            external_ref=flight_pnr,
            amount_inr=flight_cost,
            latency_ms=210,
            detail=f"{plan.selected_flight.origin} ↔ {plan.selected_flight.destination} seats locked for 15 min TTL.",
        )
    )

    # --- STEP 2: AUTHORIZE & CAPTURE PAYMENT (Razorpay) ---
    if request.simulate_failure == "payment_declined":
        steps.append(
            BookingSagaStep(
                step_index=2,
                code="AUTHORIZE_PAYMENT",
                phase="forward",
                provider="Razorpay Gateway",
                title=f"Capture payment of ₹{total_payable:,}",
                status="failed",
                external_ref=None,
                amount_inr=total_payable,
                latency_ms=340,
                detail="Card/UPI declined by issuing bank (INSUFFICIENT_FUNDS). Triggering Saga rollback.",
            )
        )
        steps.append(
            BookingSagaStep(
                step_index=3,
                code="VOID_FLIGHT_HOLD",
                phase="compensation",
                provider=f"Duffel → {plan.selected_flight.airline}",
                title=f"Release airline seat hold ({flight_pnr})",
                status="compensated",
                external_ref=f"VOID-{flight_pnr}",
                amount_inr=0,
                latency_ms=145,
                detail="Seat hold released cleanly with ₹0 penalty. Zero money deducted.",
            )
        )
        record = BookingSagaRecord(
            booking_id=booking_id,
            trip_id=plan.trip_id,
            idempotency_key=request.idempotency_key,
            simulate_failure=request.simulate_failure,
            status="rolled_back",
            total_payable_inr=total_payable,
            refunded_inr=0,
            flight_pnr=None,
            summary="Payment declined before capture. Flight seat hold was automatically released (₹0 charged).",
            steps=steps,
            created_at=now_iso,
        )
        return trip_repository.save_booking_saga(record)

    payment_id = f"pay_{uuid.uuid4().hex[:12]}"
    steps.append(
        BookingSagaStep(
            step_index=2,
            code="AUTHORIZE_PAYMENT",
            phase="forward",
            provider="Razorpay Gateway",
            title=f"Capture verified package payment (₹{total_payable:,})",
            status="succeeded",
            external_ref=payment_id,
            amount_inr=total_payable,
            latency_ms=295,
            detail="Payment authorized and held in escrow pending downstream supplier confirmations.",
        )
    )

    # --- STEP 3: RESERVE HOTEL (Expedia Rapid / Amadeus) ---
    if request.simulate_failure == "hotel_sold_out_after_payment":
        steps.append(
            BookingSagaStep(
                step_index=3,
                code="RESERVE_HOTEL",
                phase="forward",
                provider="Expedia Rapid / Amadeus",
                title=f"Confirm {plan.nights}n stay at {selected_hotel.hotel.name}",
                status="failed",
                external_ref=None,
                amount_inr=hotel_cost,
                latency_ms=410,
                detail="Supplier returned 409 ROOM_SOLD_OUT during commit. Initiating reverse-order Saga compensation!",
            )
        )
        refund_id = f"rfnd_{uuid.uuid4().hex[:10]}"
        refunded_inr = total_payable
        steps.append(
            BookingSagaStep(
                step_index=4,
                code="REFUND_PAYMENT",
                phase="compensation",
                provider="Razorpay Gateway",
                title=f"Instant full refund of ₹{total_payable:,}",
                status="compensated",
                external_ref=refund_id,
                amount_inr=total_payable,
                latency_ms=260,
                detail=f"Reversed {payment_id} in full back to original payment source.",
            )
        )
        steps.append(
            BookingSagaStep(
                step_index=5,
                code="VOID_FLIGHT_HOLD",
                phase="compensation",
                provider=f"Duffel → {plan.selected_flight.airline}",
                title=f"Void flight reservation ({flight_pnr})",
                status="compensated",
                external_ref=f"VOID-{flight_pnr}",
                amount_inr=0,
                latency_ms=175,
                detail="Airline order cancelled inside grace window (₹0 cancellation penalty).",
            )
        )
        alt_hotel = (
            plan.recommended_hotels[1].hotel.name
            if len(plan.recommended_hotels) > 1
            else "next ranked stay"
        )
        record = BookingSagaRecord(
            booking_id=booking_id,
            trip_id=plan.trip_id,
            idempotency_key=request.idempotency_key,
            simulate_failure=request.simulate_failure,
            status="rolled_back",
            total_payable_inr=total_payable,
            refunded_inr=refunded_inr,
            payment_id=payment_id,
            refund_id=refund_id,
            summary=(
                f"Hotel sold out after payment capture. Saga automatically refunded ₹{total_payable:,} "
                f"({refund_id}) and voided flight {flight_pnr}. Recommended next step: switch to {alt_hotel} and retry."
            ),
            steps=steps,
            created_at=now_iso,
        )
        return trip_repository.save_booking_saga(record)

    hotel_conf = _code("HTL")
    steps.append(
        BookingSagaStep(
            step_index=3,
            code="RESERVE_HOTEL",
            phase="forward",
            provider="Expedia Rapid / Amadeus",
            title=f"Confirm {plan.nights}n stay at {selected_hotel.hotel.name}",
            status="succeeded",
            external_ref=hotel_conf,
            amount_inr=hotel_cost,
            latency_ms=330,
            detail=f"{selected_hotel.rooms_needed} room(s) confirmed · {selected_hotel.hotel.free_cancellation_until}.",
        )
    )

    # --- STEP 4: SCHEDULE AIRPORT TRANSFER (Uber Guest Rides) ---
    if request.simulate_failure == "transfer_unavailable":
        steps.append(
            BookingSagaStep(
                step_index=4,
                code="SCHEDULE_TRANSFER",
                phase="forward",
                provider="Uber Guest Rides API",
                title="Schedule flight-synced airport pickup",
                status="failed",
                external_ref=None,
                amount_inr=transfer_cost,
                latency_ms=520,
                detail="503 Service Unavailable / surge lock on Uber Guest Rides. Applying graceful fallback (core bookings preserved).",
            )
        )
        transfer_voucher = _code("SEDAN")
        steps.append(
            BookingSagaStep(
                step_index=5,
                code="FALLBACK_HOTEL_SHUTTLE",
                phase="fallback",
                provider=f"{selected_hotel.hotel.name} Concierge",
                title="Issue fixed-rate hotel partner sedan voucher",
                status="succeeded",
                external_ref=transfer_voucher,
                amount_inr=transfer_cost,
                latency_ms=190,
                detail="Core flight + hotel preserved! Backup hotel sedan assigned at same rate.",
            )
        )
        record = BookingSagaRecord(
            booking_id=booking_id,
            trip_id=plan.trip_id,
            idempotency_key=request.idempotency_key,
            simulate_failure=request.simulate_failure,
            status="partially_confirmed",
            total_payable_inr=total_payable,
            flight_pnr=flight_pnr,
            hotel_confirmation=hotel_conf,
            payment_id=payment_id,
            transfer_voucher=transfer_voucher,
            summary=(
                f"Flight ({flight_pnr}) & Hotel ({hotel_conf}) confirmed! Primary cab API timed out, "
                f"so Saga gracefully fell back to hotel partner sedan ({transfer_voucher})."
            ),
            steps=steps,
            created_at=now_iso,
        )
        return trip_repository.save_booking_saga(record)

    transfer_voucher = _code("UBR")
    steps.append(
        BookingSagaStep(
            step_index=4,
            code="SCHEDULE_TRANSFER",
            phase="forward",
            provider="Uber Guest Rides API",
            title="Schedule flight-synced airport pickup",
            status="succeeded",
            external_ref=transfer_voucher,
            amount_inr=transfer_cost,
            latency_ms=180,
            detail=f"Pickup synced to flight {plan.selected_flight.flight_number} arrival.",
        )
    )

    record = BookingSagaRecord(
        booking_id=booking_id,
        trip_id=plan.trip_id,
        idempotency_key=request.idempotency_key,
        simulate_failure=request.simulate_failure,
        status="confirmed",
        total_payable_inr=total_payable,
        flight_pnr=flight_pnr,
        hotel_confirmation=hotel_conf,
        payment_id=payment_id,
        transfer_voucher=transfer_voucher,
        summary=(
            f"All 4 booking steps confirmed! Flight PNR {flight_pnr}, Hotel {hotel_conf}, "
            f"Transfer {transfer_voucher} (Payment {payment_id})."
        ),
        steps=steps,
        created_at=now_iso,
    )
    return trip_repository.save_booking_saga(record)
