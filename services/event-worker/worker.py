"""Transactional Outbox Event Worker (Phase 7 — Guide §5).

Polls `integration_outbox` in Core PostgreSQL using `FOR UPDATE SKIP LOCKED`,
dispatches idempotent Graph upserts to `graph-service` (single-writer LadybugDB),
records immutable audit entries in `ai-postgres`, retries transient failures
with attempt tracking, and moves exhausted events to `DEAD_LETTER` without
ever deleting event history.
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
from handlers.event_router import build_graph_projection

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


def record_ai_audit(ai_conn: psycopg.Connection[Any], event: dict[str, Any], result: dict[str, Any]) -> None:
    with ai_conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO ai_audit_logs (
                actor_id, action_type, target_entity, request_payload, response_payload, status
            ) VALUES (%s, %s, %s, %s::jsonb, %s::jsonb, %s)
            """,
            (
                "event-worker",
                f"OUTBOX_{event['event_type']}",
                f"{event['aggregate_type']}:{event['aggregate_id']}",
                json.dumps({"event_id": str(event["event_id"]), "idempotency_key": event["idempotency_key"]}),
                json.dumps(result),
                "SUCCESS",
            ),
        )
    ai_conn.commit()


def process_batch_once(
    core_conn: psycopg.Connection[Any],
    ai_conn: psycopg.Connection[Any],
    http_client: httpx.Client,
) -> int:
    processed = 0
    with core_conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT event_id, event_type, aggregate_type, aggregate_id,
                   source_version, idempotency_key, payload, attempt_count
            FROM integration_outbox
            WHERE processing_status IN ('PENDING', 'FAILED')
              AND attempt_count < %s
            ORDER BY occurred_at ASC
            LIMIT %s
            FOR UPDATE SKIP LOCKED
            """,
            (settings.outbox_max_attempts, settings.outbox_batch_size),
        )
        rows = cur.fetchall()
        for row in rows:
            event_id = row["event_id"]
            attempts = int(row["attempt_count"]) + 1
            try:
                projection = build_graph_projection(dict(row))
                graph_res = dispatch_to_graph(http_client, projection)
                record_ai_audit(ai_conn, dict(row), graph_res)
                cur.execute(
                    """
                    UPDATE integration_outbox
                    SET processing_status = 'PUBLISHED',
                        published_at = %s,
                        attempt_count = %s,
                        last_error = NULL
                    WHERE event_id = %s
                    """,
                    (datetime.now(timezone.utc), attempts, event_id),
                )
                processed += 1
            except Exception as exc:
                next_status = compute_next_status(attempts, settings.outbox_max_attempts)
                logger.warning("Event %s failed (attempt %d -> %s): %s", event_id, attempts, next_status, exc)
                cur.execute(
                    """
                    UPDATE integration_outbox
                    SET processing_status = %s,
                        attempt_count = %s,
                        last_error = %s
                    WHERE event_id = %s
                    """,
                    (next_status, attempts, str(exc)[:500], event_id),
                )
    core_conn.commit()
    return processed


def main() -> None:
    parser = argparse.ArgumentParser(description="Siparis Takip Transactional Outbox Event Worker")
    parser.add_argument("--once", action="store_true", help="Process a single batch and exit")
    args = parser.parse_args()

    logger.info("Starting Outbox Event Worker (graph=%s)", settings.graph_api_url)
    with (
        psycopg.connect(settings.core_database_url) as core_conn,
        psycopg.connect(settings.ai_database_url) as ai_conn,
        httpx.Client() as http_client,
    ):
        while True:
            count = process_batch_once(core_conn, ai_conn, http_client)
            if count > 0:
                logger.info("Published %d outbox event(s) to LadybugDB + AI DB", count)
            if args.once:
                break
            time.sleep(settings.outbox_poll_interval_seconds)


if __name__ == "__main__":
    main()
