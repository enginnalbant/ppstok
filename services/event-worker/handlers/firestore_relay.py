"""Firestore -> PostgreSQL Outbox Relay (Wave 3 / P1 Remediation).

Reads Firestore `integrationOutbox` documents using a monotonic cursor/checkpoint,
validates each envelope via `normalize_outbox_envelope()`, and ingests them
idempotently into Core PostgreSQL `integration_outbox` via `ingest_firestore_outbox_batch()`.
Never deletes Firestore outbox history; tracks checkpoint and relay lag for health reporting.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Callable, Iterable

from handlers.firestore_bridge import ingest_firestore_outbox_batch

logger = logging.getLogger("event-worker.firestore-relay")


@dataclass
class RelayCheckpoint:
    last_occurred_at: str | None = None
    last_event_id: str | None = None
    last_synced_at: str | None = None
    total_inserted: int = 0
    total_duplicates: int = 0
    total_dlq_routed: int = 0


class FirestoreOutboxRelay:
    """Crash-safe, idempotent Firestore -> PostgreSQL outbox relay."""

    def __init__(
        self,
        fetch_batch: Callable[[str | None, int], Iterable[dict[str, Any]]],
        *,
        batch_size: int = 100,
    ) -> None:
        self._fetch_batch = fetch_batch
        self._batch_size = max(1, batch_size)
        self.checkpoint = RelayCheckpoint()

    def relay_once(self, core_conn: Any) -> dict[str, Any]:
        docs = list(self._fetch_batch(self.checkpoint.last_occurred_at, self._batch_size))
        if not docs:
            return {
                "fetched": 0,
                "inserted": 0,
                "duplicates": 0,
                "dlq_routed": 0,
                "checkpoint": self.health_snapshot(),
            }

        counts = ingest_firestore_outbox_batch(core_conn, docs)

        # Advance checkpoint only AFTER core_conn.commit() succeeds inside ingest_firestore_outbox_batch.
        # If the process crashes before advancing, re-reading is safe because PG ON CONFLICT DO NOTHING deduplicates.
        last_doc = docs[-1]
        occurred = last_doc.get("occurredAt") or last_doc.get("occurred_at")
        event_id = last_doc.get("eventId") or last_doc.get("event_id") or last_doc.get("id")
        if occurred:
            self.checkpoint.last_occurred_at = str(occurred)
        if event_id:
            self.checkpoint.last_event_id = str(event_id)
        self.checkpoint.last_synced_at = datetime.now(timezone.utc).isoformat()
        self.checkpoint.total_inserted += counts["inserted"]
        self.checkpoint.total_duplicates += counts["duplicates"]
        self.checkpoint.total_dlq_routed += counts["dlq_routed"]

        return {
            "fetched": len(docs),
            **counts,
            "checkpoint": self.health_snapshot(),
        }

    def health_snapshot(self) -> dict[str, Any]:
        return {
            "lastOccurredAt": self.checkpoint.last_occurred_at,
            "lastEventId": self.checkpoint.last_event_id,
            "lastSyncedAt": self.checkpoint.last_synced_at,
            "totalInserted": self.checkpoint.total_inserted,
            "totalDuplicates": self.checkpoint.total_duplicates,
            "totalDlqRouted": self.checkpoint.total_dlq_routed,
        }


def build_firebase_admin_fetcher(collection_name: str = "integrationOutbox") -> Callable[[str | None, int], list[dict[str, Any]]]:
    """Lazily initializes firebase_admin Firestore client for production relay runs."""
    import firebase_admin
    from firebase_admin import firestore

    if not firebase_admin._apps:
        firebase_admin.initialize_app()
    db = firestore.client()

    def _fetch(cursor_occurred_at: str | None, limit: int) -> list[dict[str, Any]]:
        query = db.collection(collection_name).order_by("occurredAt")
        if cursor_occurred_at:
            query = query.where("occurredAt", ">=", cursor_occurred_at)
        docs = []
        for snap in query.limit(limit).stream():
            data = snap.to_dict() or {}
            data.setdefault("id", snap.id)
            docs.append(data)
        return docs

    return _fetch
