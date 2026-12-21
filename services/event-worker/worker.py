"""Transactional Outbox Event Worker (Phase 7 + Wave D / Paket D1).

Polls due rows in `integration_outbox` (`next_attempt_at <= NOW()`) using
`FOR UPDATE SKIP LOCKED`, normalizes versioned envelopes, applies monotonic
idempotent stock projections in Core PostgreSQL, dispatches Graph upserts to
`graph-service`, writes schema-aligned immutable audit entries to `ai_audit_logs`,
retries transient failures with exponential backoff, and routes permanent or
exhausted failures into `integration_outbox_dlq` without deleting history.
"""

from __future__ import annotations

import argparse
import json
import logging
import time
from datetime import datetime, timezone
from typing import Any

import httpx
import psycopg
from psycopg.rows import dict_row

from config import settings
from handlers.envelope import normalize_outbox_envelope
from handlers.event_router import build_graph_projection
from handlers.firestore_bridge import apply_stock_projection_pg
from handlers.retry_policy import classify_failure

logging.basicConfig(level=logging.INFO, format="%(asctime)s [event-worker] %(levelname)s %(message)s")
logger = logging.getLogger("event-worker")


def compute_next_status(attempt_count: int, max_attempts: int) -> str:
    return "DEAD_LETTER" if attempt_count >= max_attempts else "FAILED"


def dispatch_to_graph(client: httpx.Client, projection: dict[str, Any]) -> dict[str, Any]:
    resp = client.post(
        f"{settings.graph_api_url.rstrip('/')}/api/graph/upsert",
        json=projection,
        timeout=10.0,
    )
    resp.raise_for_status()
    return resp.json()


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


def process_batch_once(
    core_conn: Any,
    ai_conn: Any,
    http_client: Any,
    *,
    now: datetime | None = None,
) -> int:
    processed = 0
    ts = now or datetime.now(timezone.utc)
    with core_conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT event_id, event_version, event_type, aggregate_type, aggregate_id,
                   source_system, source_version, idempotency_key, correlation_id,
                   actor, payload, occurred_at, attempt_count
            FROM integration_outbox
            WHERE processing_status IN ('PENDING', 'FAILED')
              AND attempt_count < %s
              AND next_attempt_at <= %s
            ORDER BY next_attempt_at ASC, occurred_at ASC
            LIMIT %s
            FOR UPDATE SKIP LOCKED
            """,
            (settings.outbox_max_attempts, ts, settings.outbox_batch_size),
        )
        rows = cur.fetchall()
        for row in rows:
            row_dict = dict(row)
            event_id = row_dict["event_id"]
            attempts = int(row_dict.get("attempt_count") or 0) + 1
            try:
                envelope = normalize_outbox_envelope(row_dict)
                proj_outcome = apply_stock_projection_pg(cur, envelope)
                if proj_outcome.status in ("DUPLICATE_SKIPPED", "STALE_VERSION_SKIPPED"):
                    graph_res = {"status": proj_outcome.status.lower(), "event_id": event_id}
                else:
                    projection = build_graph_projection(envelope)
                    graph_res = dispatch_to_graph(http_client, projection)
                record_ai_audit(ai_conn, envelope, graph_res, proj_outcome.status)
                cur.execute(
                    """
                    UPDATE integration_outbox
                    SET processing_status = 'PUBLISHED',
                        published_at = %s,
                        attempt_count = %s,
                        last_error = NULL
                    WHERE event_id = %s
                    """,
                    (ts, attempts, event_id),
                )
                processed += 1
            except Exception as exc:
                decision = classify_failure(
                    exc,
                    attempts,
                    settings.outbox_max_attempts,
                    now=ts,
                    base_seconds=settings.outbox_backoff_base_seconds,
                    max_seconds=settings.outbox_backoff_max_seconds,
                )
                err_msg = str(exc)[:500]
                logger.warning(
                    "Event %s failed (attempt %d -> %s/%s): %s",
                    event_id, attempts, decision.next_status, decision.failure_category, err_msg,
                )
                if decision.next_status == "DEAD_LETTER":
                    record_dead_letter(cur, row_dict, attempts, decision.failure_category, err_msg)
                cur.execute(
                    """
                    UPDATE integration_outbox
                    SET processing_status = %s,
                        attempt_count = %s,
                        next_attempt_at = COALESCE(%s, next_attempt_at),
                        last_error = %s
                    WHERE event_id = %s
                    """,
                    (decision.next_status, attempts, decision.next_attempt_at, err_msg, event_id),
                )
    core_conn.commit()
    return processed


def main() -> None:
    import os
    from handlers.firestore_relay import FirestoreOutboxRelay, build_firebase_admin_fetcher

    parser = argparse.ArgumentParser(description="Siparis Takip Transactional Outbox Event Worker")
    parser.add_argument("--once", action="store_true", help="Process a single batch and exit")
    parser.add_argument(
        "--relay-firestore",
        action="store_true",
        default=os.getenv("FIRESTORE_RELAY_ENABLED", "").lower() in ("1", "true", "yes"),
        help="Relay Firestore integrationOutbox documents into PostgreSQL before dispatching",
    )
    args = parser.parse_args()

    relay: FirestoreOutboxRelay | None = None
    if args.relay_firestore:
        relay = FirestoreOutboxRelay(build_firebase_admin_fetcher(), batch_size=settings.outbox_batch_size)
        logger.info("FirestoreOutboxRelay enabled (collection=integrationOutbox)")

    logger.info("Starting Outbox Event Worker (graph=%s)", settings.graph_api_url)
    with (
        psycopg.connect(settings.core_database_url) as core_conn,
        psycopg.connect(settings.ai_database_url) as ai_conn,
        httpx.Client() as http_client,
    ):
        while True:
            if relay is not None:
                relay_res = relay.relay_once(core_conn)
                if relay_res["fetched"] > 0:
                    logger.info("Relayed Firestore batch: %s", relay_res)
            count = process_batch_once(core_conn, ai_conn, http_client)
            if count > 0:
                logger.info("Published %d outbox event(s) to Graph + AI DB", count)
            if args.once:
                break
            time.sleep(settings.outbox_poll_interval_seconds)


if __name__ == "__main__":
    main()
