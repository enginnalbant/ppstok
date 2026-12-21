"""Firestore -> PostgreSQL Outbox Bridge (delegates pure transition to stock_transition)."""
from __future__ import annotations

import json
from typing import Any, Iterable

from handlers.envelope import PermanentEnvelopeError, normalize_outbox_envelope
from handlers.stock_transition import (
    PROJECTION_CONSUMER_NAME,
    STOCK_EVENT_TYPES,
    ProjectionOutcome,
    evaluate_stock_projection_transition,
)

__all__ = [
    "PROJECTION_CONSUMER_NAME",
    "STOCK_EVENT_TYPES",
    "ProjectionOutcome",
    "apply_stock_projection_pg",
    "evaluate_stock_projection_transition",
    "ingest_firestore_outbox_batch",
]


def ingest_firestore_outbox_batch(core_conn: Any, firestore_docs: Iterable[dict[str, Any]]) -> dict[str, int]:
    """Ingests Firestore integrationOutbox docs idempotently into Core PG integration_outbox."""
    inserted = duplicates = dlq_routed = 0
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
                        fallback_id, 1,
                        str(raw_doc.get("eventType") or raw_doc.get("event_type") or "UNKNOWN")[:64],
                        str(raw_doc.get("aggregateType") or raw_doc.get("aggregate_type") or "UNKNOWN")[:64],
                        str(raw_doc.get("aggregateId") or raw_doc.get("aggregate_id") or fallback_id)[:128],
                        1,
                        str(raw_doc.get("idempotencyKey") or raw_doc.get("idempotency_key") or fallback_id)[:160],
                        str(raw_doc.get("correlationId") or raw_doc.get("correlation_id") or fallback_id)[:128],
                        str(raw_doc.get("actor") or "firestore-bridge")[:120],
                        json.dumps(raw_doc if isinstance(raw_doc, dict) else {"raw": str(raw_doc)}),
                        1, "PERMANENT_VALIDATION", str(exc)[:500],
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
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, 'PENDING', 0, NOW())
                ON CONFLICT (idempotency_key) DO NOTHING
                """,
                (
                    env["event_id"], env["event_version"], env["event_type"], env["aggregate_type"],
                    env["aggregate_id"], env["source_system"], env["source_version"], env["idempotency_key"],
                    env["correlation_id"], env["actor"], json.dumps(env["payload"]), env["occurred_at"],
                ),
            )
            if getattr(cur, "rowcount", 0) == 1:
                inserted += 1
            else:
                duplicates += 1
    core_conn.commit()
    return {"inserted": inserted, "duplicates": duplicates, "dlq_routed": dlq_routed}


def apply_stock_projection_pg(
    cur: Any, envelope: dict[str, Any], consumer_name: str = PROJECTION_CONSUMER_NAME
) -> ProjectionOutcome:
    event_id, idem_key = envelope["event_id"], envelope["idempotency_key"]
    cur.execute(
        "SELECT outcome FROM outbox_consumer_receipts WHERE consumer_name = %s AND (event_id = %s OR idempotency_key = %s) LIMIT 1",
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
        "SELECT inventory_scope_id, part_id, product_code, last_source_version, last_event_id, projected_qty, reserved_qty, last_warehouse_id, last_location_id FROM stock_projection_state WHERE inventory_scope_id = %s AND part_id = %s FOR UPDATE",
        (scope_id, part_id),
    )
    existing = cur.fetchone()
    decision, next_state = evaluate_stock_projection_transition(dict(existing) if existing else None, envelope)
    if decision == "APPLIED" and next_state is not None:
        cur.execute(
            """
            INSERT INTO stock_projection_state (
                inventory_scope_id, part_id, product_code, last_source_version, last_event_id,
                projected_qty, reserved_qty, last_warehouse_id, last_location_id, last_movement_type, updated_at
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW())
            ON CONFLICT (inventory_scope_id, part_id) DO UPDATE SET
                product_code = EXCLUDED.product_code, last_source_version = EXCLUDED.last_source_version,
                last_event_id = EXCLUDED.last_event_id, projected_qty = EXCLUDED.projected_qty,
                reserved_qty = EXCLUDED.reserved_qty, last_warehouse_id = EXCLUDED.last_warehouse_id,
                last_location_id = EXCLUDED.last_location_id, last_movement_type = EXCLUDED.last_movement_type, updated_at = NOW()
            WHERE stock_projection_state.last_source_version < EXCLUDED.last_source_version
            """,
            (
                next_state["inventory_scope_id"], next_state["part_id"], next_state["product_code"],
                next_state["last_source_version"], next_state["last_event_id"], next_state["projected_qty"],
                next_state["reserved_qty"], next_state["last_warehouse_id"], next_state["last_location_id"],
                next_state["last_movement_type"],
            ),
        )
    cur.execute(
        "INSERT INTO outbox_consumer_receipts (consumer_name, event_id, idempotency_key, event_version, event_type, aggregate_type, aggregate_id, source_version, outcome) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) ON CONFLICT DO NOTHING",
        (consumer_name, event_id, idem_key, envelope["event_version"], envelope["event_type"], envelope["aggregate_type"], envelope["aggregate_id"], envelope["source_version"], decision),
    )
    return ProjectionOutcome(
        status=decision, event_id=event_id, part_id=part_id, source_version=envelope["source_version"],
        projected_qty=next_state["projected_qty"] if next_state else None,
        reserved_qty=next_state["reserved_qty"] if next_state else None,
    )
