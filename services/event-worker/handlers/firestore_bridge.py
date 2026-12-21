"""Firestore -> PostgreSQL Outbox Bridge & Monotonic Stock Projection (Wave D / Paket D1).

Ingests versioned Firestore `integrationOutbox` documents idempotently into Core
PostgreSQL `integration_outbox`, and projects stock lifecycle events onto
`stock_projection_state` with:
  1. Consumer idempotency (`outbox_consumer_receipts` keyed by consumer + event/idempotency_key).
  2. Strict monotonic `source_version` guard (stale/out-of-order events are skipped).
  3. Strictly parameterized SQL queries.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Iterable

from handlers.envelope import PermanentEnvelopeError, normalize_outbox_envelope

STOCK_EVENT_TYPES: frozenset[str] = frozenset({
    "StockReceived",
    "StockIssued",
    "StockTransferred",
    "StockAdjusted",
    "StockReserved",
    "StockReleased",
})

PROJECTION_CONSUMER_NAME = "pg_stock_projection_v1"


@dataclass(frozen=True)
class ProjectionOutcome:
    status: str  # 'APPLIED' | 'DUPLICATE_SKIPPED' | 'STALE_VERSION_SKIPPED' | 'NON_STOCK_PASSTHROUGH'
    event_id: str
    part_id: str | None = None
    source_version: int | None = None
    projected_qty: float | None = None
    reserved_qty: float | None = None


def evaluate_stock_projection_transition(
    existing: dict[str, Any] | None,
    envelope: dict[str, Any],
) -> tuple[str, dict[str, Any] | None]:
    """Pure state transition for a single stock event with monotonic source_version guard."""
    event_type = envelope["event_type"]
    if event_type not in STOCK_EVENT_TYPES:
        return ("NON_STOCK_PASSTHROUGH", None)

    payload = envelope["payload"]
    part_id = str(payload.get("partId") or payload.get("productCode") or envelope["aggregate_id"]).strip()
    if not part_id:
        raise PermanentEnvelopeError("Stock event missing partId/productCode")

    scope_id = str(payload.get("inventoryScopeId") or "default").strip() or "default"
    product_code = str(payload.get("productCode") or part_id).strip()
    incoming_version = int(envelope["source_version"])

    if existing is not None:
        prev_version = int(existing["last_source_version"])
        if incoming_version <= prev_version:
            return ("STALE_VERSION_SKIPPED", None)

    prev_qty = float(existing["projected_qty"]) if existing is not None else 0.0
    prev_reserved = float(existing["reserved_qty"]) if existing is not None else 0.0

    resulting_qty_raw = payload.get("resultingQty")
    delta_raw = payload.get("quantityDelta")
    movement_raw = payload.get("movementQty", payload.get("quantity", 0))

    if resulting_qty_raw is not None and not isinstance(resulting_qty_raw, bool):
        next_qty = float(resulting_qty_raw)
    elif delta_raw is not None and not isinstance(delta_raw, bool):
        next_qty = prev_qty + float(delta_raw)
    else:
        qty = float(movement_raw or 0)
        if event_type == "StockReceived":
            next_qty = prev_qty + abs(qty)
        elif event_type == "StockIssued":
            next_qty = prev_qty - abs(qty)
        else:
            next_qty = prev_qty

    next_reserved = prev_reserved
    if event_type == "StockReserved":
        next_reserved = max(0.0, prev_reserved + abs(float(movement_raw or 0)))
    elif event_type == "StockReleased":
        next_reserved = max(0.0, prev_reserved - abs(float(movement_raw or 0)))

    warehouse_id = str(
        payload.get("targetWarehouseId") or payload.get("warehouseId") or (existing or {}).get("last_warehouse_id") or ""
    ) or None
    location_id = str(
        payload.get("targetLocationId") or payload.get("locationId") or (existing or {}).get("last_location_id") or ""
    ) or None

    next_state = {
        "inventory_scope_id": scope_id,
        "part_id": part_id,
        "product_code": product_code,
        "last_source_version": incoming_version,
        "last_event_id": envelope["event_id"],
        "projected_qty": round(next_qty, 4),
        "reserved_qty": round(next_reserved, 4),
        "last_warehouse_id": warehouse_id,
        "last_location_id": location_id,
        "last_movement_type": str(payload.get("lifecycleKind") or event_type),
    }
    return ("APPLIED", next_state)


def ingest_firestore_outbox_batch(
    core_conn: Any,
    firestore_docs: Iterable[dict[str, Any]],
) -> dict[str, int]:
    """Ingests Firestore integrationOutbox docs idempotently into Core PG integration_outbox."""
    inserted = 0
    duplicates = 0
    dlq_routed = 0

    with core_conn.cursor() as cur:
        for raw_doc in firestore_docs:
            try:
                env = normalize_outbox_envelope(raw_doc)
            except PermanentEnvelopeError as exc:
                fallback_id = str(raw_doc.get("eventId") or raw_doc.get("id") or "invalid_event")[:128]
                cur.execute(
                    """
                    INSERT INTO integration_outbox_dlq (
                        event_id, event_version, event_type, aggregate_type, aggregate_id,
                        source_version, idempotency_key, correlation_id, actor, payload,
                        attempt_count, failure_category, last_error
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s)
                    ON CONFLICT (event_id) DO UPDATE SET
                        attempt_count = integration_outbox_dlq.attempt_count + 1,
                        last_error = EXCLUDED.last_error,
                        failed_at = NOW()
                    """,
                    (
                        fallback_id,
                        1,
                        str(raw_doc.get("eventType") or raw_doc.get("event_type") or "UNKNOWN")[:64],
                        str(raw_doc.get("aggregateType") or raw_doc.get("aggregate_type") or "UNKNOWN")[:64],
                        str(raw_doc.get("aggregateId") or raw_doc.get("aggregate_id") or fallback_id)[:128],
                        1,
                        str(raw_doc.get("idempotencyKey") or raw_doc.get("idempotency_key") or fallback_id)[:160],
                        str(raw_doc.get("correlationId") or raw_doc.get("correlation_id") or fallback_id)[:128],
                        str(raw_doc.get("actor") or "firestore-bridge")[:120],
                        json.dumps(raw_doc if isinstance(raw_doc, dict) else {"raw": str(raw_doc)}),
                        1,
                        "PERMANENT_VALIDATION",
                        str(exc)[:500],
                    ),
                )
                dlq_routed += 1
                continue

            cur.execute(
                """
                INSERT INTO integration_outbox (
                    event_id, event_version, event_type, aggregate_type, aggregate_id,
                    source_system, source_version, idempotency_key, correlation_id,
                    actor, payload, occurred_at, processing_status, attempt_count, next_attempt_at
                ) VALUES (
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s,
                    %s, %s::jsonb, %s, 'PENDING', 0, NOW()
                )
                ON CONFLICT (idempotency_key) DO NOTHING
                """,
                (
                    env["event_id"],
                    env["event_version"],
                    env["event_type"],
                    env["aggregate_type"],
                    env["aggregate_id"],
                    env["source_system"],
                    env["source_version"],
                    env["idempotency_key"],
                    env["correlation_id"],
                    env["actor"],
                    json.dumps(env["payload"]),
                    env["occurred_at"],
                ),
            )
            if getattr(cur, "rowcount", 0) == 1:
                inserted += 1
            else:
                duplicates += 1

    core_conn.commit()
    return {"inserted": inserted, "duplicates": duplicates, "dlq_routed": dlq_routed}


def apply_stock_projection_pg(
    cur: Any,
    envelope: dict[str, Any],
    consumer_name: str = PROJECTION_CONSUMER_NAME,
) -> ProjectionOutcome:
    """Applies a stock event inside an active PG transaction with consumer idempotency & monotonic guard."""
    event_id = envelope["event_id"]
    idem_key = envelope["idempotency_key"]

    cur.execute(
        """
        SELECT outcome FROM outbox_consumer_receipts
        WHERE consumer_name = %s AND (event_id = %s OR idempotency_key = %s)
        LIMIT 1
        """,
        (consumer_name, event_id, idem_key),
    )
    if cur.fetchone() is not None:
        return ProjectionOutcome(status="DUPLICATE_SKIPPED", event_id=event_id)

    if envelope["event_type"] not in STOCK_EVENT_TYPES:
        return ProjectionOutcome(status="NON_STOCK_PASSTHROUGH", event_id=event_id)

    payload = envelope["payload"]
    scope_id = str(payload.get("inventoryScopeId") or "default").strip() or "default"
    part_id = str(payload.get("partId") or payload.get("productCode") or envelope["aggregate_id"]).strip()

    cur.execute(
        """
        SELECT inventory_scope_id, part_id, product_code, last_source_version,
               last_event_id, projected_qty, reserved_qty, last_warehouse_id, last_location_id
        FROM stock_projection_state
        WHERE inventory_scope_id = %s AND part_id = %s
        FOR UPDATE
        """,
        (scope_id, part_id),
    )
    existing = cur.fetchone()
    decision, next_state = evaluate_stock_projection_transition(dict(existing) if existing else None, envelope)

    if decision == "APPLIED" and next_state is not None:
        cur.execute(
            """
            INSERT INTO stock_projection_state (
                inventory_scope_id, part_id, product_code, last_source_version,
                last_event_id, projected_qty, reserved_qty,
                last_warehouse_id, last_location_id, last_movement_type, updated_at
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW())
            ON CONFLICT (inventory_scope_id, part_id) DO UPDATE SET
                product_code = EXCLUDED.product_code,
                last_source_version = EXCLUDED.last_source_version,
                last_event_id = EXCLUDED.last_event_id,
                projected_qty = EXCLUDED.projected_qty,
                reserved_qty = EXCLUDED.reserved_qty,
                last_warehouse_id = EXCLUDED.last_warehouse_id,
                last_location_id = EXCLUDED.last_location_id,
                last_movement_type = EXCLUDED.last_movement_type,
                updated_at = NOW()
            WHERE stock_projection_state.last_source_version < EXCLUDED.last_source_version
            """,
            (
                next_state["inventory_scope_id"],
                next_state["part_id"],
                next_state["product_code"],
                next_state["last_source_version"],
                next_state["last_event_id"],
                next_state["projected_qty"],
                next_state["reserved_qty"],
                next_state["last_warehouse_id"],
                next_state["last_location_id"],
                next_state["last_movement_type"],
            ),
        )

    cur.execute(
        """
        INSERT INTO outbox_consumer_receipts (
            consumer_name, event_id, idempotency_key, event_version,
            event_type, aggregate_type, aggregate_id, source_version, outcome
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        ON CONFLICT DO NOTHING
        """,
        (
            consumer_name,
            event_id,
            idem_key,
            envelope["event_version"],
            envelope["event_type"],
            envelope["aggregate_type"],
            envelope["aggregate_id"],
            envelope["source_version"],
            decision,
        ),
    )

    return ProjectionOutcome(
        status=decision,
        event_id=event_id,
        part_id=part_id,
        source_version=envelope["source_version"],
        projected_qty=next_state["projected_qty"] if next_state else None,
        reserved_qty=next_state["reserved_qty"] if next_state else None,
    )
