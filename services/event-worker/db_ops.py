"""PostgreSQL persistence helpers for event-worker (audit & DLQ)."""
from __future__ import annotations

import json
from typing import Any


def record_ai_audit(
    ai_conn: Any,
    envelope: dict[str, Any],
    result: dict[str, Any],
    projection_status: str,
) -> None:
    """Writes an immutable audit entry matching database/ai/001_ai_schema.sql."""
    entity_ref = f"{envelope['aggregate_type']}:{envelope['aggregate_id']}"
    with ai_conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO ai_audit_logs (
                user_id, ai_session_id, tool_name, action,
                parameters_json, approval_status, result_summary,
                related_entity_ids, correlation_id
            ) VALUES (%s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s)
            """,
            (
                str(envelope["actor"])[:120],
                "event-worker",
                "outbox_projection",
                f"OUTBOX_{envelope['event_type']}"[:80],
                json.dumps({
                    "event_id": envelope["event_id"],
                    "event_version": envelope["event_version"],
                    "source_version": envelope["source_version"],
                    "idempotency_key": envelope["idempotency_key"],
                    "projection_status": projection_status,
                }),
                "NOT_REQUIRED",
                json.dumps(result)[:1000],
                [entity_ref],
                str(envelope["correlation_id"])[:128],
            ),
        )
    ai_conn.commit()


def record_dead_letter(
    cur: Any,
    row: dict[str, Any],
    attempts: int,
    failure_category: str,
    error_text: str,
) -> None:
    payload_obj = row.get("payload") if isinstance(row.get("payload"), dict) else {"raw": str(row.get("payload"))}
    cur.execute(
        """
        INSERT INTO integration_outbox_dlq (
            event_id, event_version, event_type, aggregate_type, aggregate_id,
            source_version, idempotency_key, correlation_id, actor, payload,
            attempt_count, failure_category, last_error
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s)
        ON CONFLICT (event_id) DO UPDATE SET
            attempt_count = EXCLUDED.attempt_count,
            failure_category = EXCLUDED.failure_category,
            last_error = EXCLUDED.last_error,
            failed_at = NOW()
        """,
        (
            str(row.get("event_id", ""))[:128],
            int(row.get("event_version") or 1),
            str(row.get("event_type", "UNKNOWN"))[:64],
            str(row.get("aggregate_type", "UNKNOWN"))[:64],
            str(row.get("aggregate_id", ""))[:128],
            max(1, int(row.get("source_version") or 1)),
            str(row.get("idempotency_key", ""))[:160],
            str(row.get("correlation_id", ""))[:128],
            str(row.get("actor", "event-worker"))[:120],
            json.dumps(payload_obj),
            attempts,
            failure_category,
            error_text[:500],
        ),
    )
