"""Transactional Outbox Event Worker (slim polling loop; DB ops in db_ops.py)."""
from __future__ import annotations

import argparse
import logging
import os
import time
from datetime import datetime, timezone
from typing import Any

import httpx
import psycopg
from psycopg.rows import dict_row

from config import settings
from db_ops import record_ai_audit, record_dead_letter
from handlers.envelope import normalize_outbox_envelope
from handlers.event_router import build_graph_projection
from handlers.firestore_bridge import apply_stock_projection_pg
from handlers.firestore_relay import FirestoreOutboxRelay, build_firebase_admin_fetcher
from handlers.retry_policy import classify_failure

logging.basicConfig(level=logging.INFO, format="%(asctime)s [event-worker] %(levelname)s %(message)s")
logger = logging.getLogger("event-worker")

__all__ = ["compute_next_status", "dispatch_to_graph", "process_batch_once", "record_ai_audit", "record_dead_letter"]


def compute_next_status(attempt_count: int, max_attempts: int) -> str:
    return "DEAD_LETTER" if attempt_count >= max_attempts else "FAILED"


def dispatch_to_graph(client: httpx.Client, projection: dict[str, Any]) -> dict[str, Any]:
    resp = client.post(f"{settings.graph_api_url.rstrip('/')}/api/graph/upsert", json=projection, timeout=10.0)
    resp.raise_for_status()
    return resp.json()


def process_batch_once(core_conn: Any, ai_conn: Any, http_client: Any, *, now: datetime | None = None) -> int:
    processed = 0
    ts = now or datetime.now(timezone.utc)
    with core_conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT event_id, event_version, event_type, aggregate_type, aggregate_id,
                   source_system, source_version, idempotency_key, correlation_id,
                   actor, payload, occurred_at, attempt_count
            FROM integration_outbox
            WHERE processing_status IN ('PENDING', 'FAILED') AND attempt_count < %s AND next_attempt_at <= %s
            ORDER BY next_attempt_at ASC, occurred_at ASC LIMIT %s
            FOR UPDATE SKIP LOCKED
            """,
            (settings.outbox_max_attempts, ts, settings.outbox_batch_size),
        )
        for row in cur.fetchall():
            row_dict = dict(row)
            event_id = row_dict["event_id"]
            attempts = int(row_dict.get("attempt_count") or 0) + 1
            try:
                envelope = normalize_outbox_envelope(row_dict)
                proj_outcome = apply_stock_projection_pg(cur, envelope)
                if proj_outcome.status in ("DUPLICATE_SKIPPED", "STALE_VERSION_SKIPPED"):
                    graph_res = {"status": proj_outcome.status.lower(), "event_id": event_id}
                else:
                    graph_res = dispatch_to_graph(http_client, build_graph_projection(envelope))
                record_ai_audit(ai_conn, envelope, graph_res, proj_outcome.status)
                cur.execute(
                    "UPDATE integration_outbox SET processing_status = 'PUBLISHED', published_at = %s, attempt_count = %s, last_error = NULL WHERE event_id = %s",
                    (ts, attempts, event_id),
                )
                processed += 1
            except Exception as exc:
                decision = classify_failure(exc, attempts, settings.outbox_max_attempts, now=ts, base_seconds=settings.outbox_backoff_base_seconds, max_seconds=settings.outbox_backoff_max_seconds)
                err_msg = str(exc)[:500]
                logger.warning("Event %s failed (attempt %d -> %s/%s): %s", event_id, attempts, decision.next_status, decision.failure_category, err_msg)
                if decision.next_status == "DEAD_LETTER":
                    record_dead_letter(cur, row_dict, attempts, decision.failure_category, err_msg)
                cur.execute(
                    "UPDATE integration_outbox SET processing_status = %s, attempt_count = %s, next_attempt_at = COALESCE(%s, next_attempt_at), last_error = %s WHERE event_id = %s",
                    (decision.next_status, attempts, decision.next_attempt_at, err_msg, event_id),
                )
    core_conn.commit()
    return processed


def main() -> None:
    parser = argparse.ArgumentParser(description="Siparis Takip Transactional Outbox Event Worker")
    parser.add_argument("--once", action="store_true", help="Process a single batch and exit")
    parser.add_argument("--relay-firestore", action="store_true", default=os.getenv("FIRESTORE_RELAY_ENABLED", "").lower() in ("1", "true", "yes"))
    args = parser.parse_args()
    relay = FirestoreOutboxRelay(build_firebase_admin_fetcher(), batch_size=settings.outbox_batch_size, persist_checkpoint=True) if args.relay_firestore else None
    logger.info("Starting Outbox Event Worker (graph=%s relay=%s)", settings.graph_api_url, bool(relay))
    with psycopg.connect(settings.core_database_url) as core_conn, psycopg.connect(settings.ai_database_url) as ai_conn, httpx.Client() as http_client:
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
