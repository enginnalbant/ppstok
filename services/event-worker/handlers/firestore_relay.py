"""Firestore -> PostgreSQL Outbox Relay (G-03: Durable compound cursor checkpoint)."""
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


def _doc_sort_key(doc: dict[str, Any]) -> tuple[str, str]:
    occurred = str(doc.get("occurredAt") or doc.get("occurred_at") or "")
    event_id = str(doc.get("eventId") or doc.get("event_id") or doc.get("id") or "")
    return (occurred, event_id)


def _is_after_cursor(doc: dict[str, Any], cursor_occurred_at: str | None, cursor_event_id: str | None) -> bool:
    if not cursor_occurred_at:
        return True
    key = _doc_sort_key(doc)
    cursor_key = (cursor_occurred_at, cursor_event_id or "")
    return key > cursor_key


def load_checkpoint_pg(core_conn: Any, relay_name: str = "firestore_outbox") -> RelayCheckpoint:
    with core_conn.cursor() as cur:
        cur.execute(
            """SELECT last_occurred_at, last_event_id, last_synced_at,
                      total_inserted, total_duplicates, total_dlq_routed
               FROM relay_checkpoints WHERE relay_name = %s""",
            (relay_name,),
        )
        row = cur.fetchone()
    if not row:
        return RelayCheckpoint()
    last_occ = row[0].isoformat() if hasattr(row[0], "isoformat") else (str(row[0]) if row[0] else None)
    last_sync = row[2].isoformat() if hasattr(row[2], "isoformat") else (str(row[2]) if row[2] else None)
    return RelayCheckpoint(
        last_occurred_at=last_occ, last_event_id=str(row[1]) if row[1] else None, last_synced_at=last_sync,
        total_inserted=int(row[3] or 0), total_duplicates=int(row[4] or 0), total_dlq_routed=int(row[5] or 0),
    )


def save_checkpoint_pg(core_conn: Any, relay_name: str, cp: RelayCheckpoint) -> None:
    with core_conn.cursor() as cur:
        cur.execute(
            """INSERT INTO relay_checkpoints (
                   relay_name, last_occurred_at, last_event_id, last_synced_at,
                   total_inserted, total_duplicates, total_dlq_routed, updated_at
               ) VALUES (%s, %s, %s, %s, %s, %s, %s, NOW())
               ON CONFLICT (relay_name) DO UPDATE SET
                   last_occurred_at = EXCLUDED.last_occurred_at,
                   last_event_id = EXCLUDED.last_event_id,
                   last_synced_at = EXCLUDED.last_synced_at,
                   total_inserted = EXCLUDED.total_inserted,
                   total_duplicates = EXCLUDED.total_duplicates,
                   total_dlq_routed = EXCLUDED.total_dlq_routed,
                   updated_at = NOW()""",
            (relay_name, cp.last_occurred_at, cp.last_event_id, cp.last_synced_at, cp.total_inserted, cp.total_duplicates, cp.total_dlq_routed),
        )
    core_conn.commit()


class FirestoreOutboxRelay:
    """Crash-safe, idempotent Firestore -> PostgreSQL outbox relay with compound cursor."""

    def __init__(
        self,
        fetch_batch: Callable[..., Iterable[dict[str, Any]]],
        *,
        batch_size: int = 100,
        relay_name: str = "firestore_outbox",
        persist_checkpoint: bool = False,
    ) -> None:
        self._fetch_batch = fetch_batch
        self._batch_size = max(1, batch_size)
        self.relay_name = relay_name
        self._persist_checkpoint = persist_checkpoint
        self._hydrated = False
        self.checkpoint = RelayCheckpoint()

    def hydrate(self, core_conn: Any) -> RelayCheckpoint:
        self.checkpoint = load_checkpoint_pg(core_conn, self.relay_name)
        self._hydrated = True
        return self.checkpoint

    def relay_once(self, core_conn: Any) -> dict[str, Any]:
        if self._persist_checkpoint and not self._hydrated:
            self.hydrate(core_conn)

        raw_docs = list(self._fetch_batch(self.checkpoint.last_occurred_at, self._batch_size))
        sorted_docs = sorted(raw_docs, key=_doc_sort_key)
        docs = [d for d in sorted_docs if _is_after_cursor(d, self.checkpoint.last_occurred_at, self.checkpoint.last_event_id)]
        if not docs:
            return {"fetched": 0, "inserted": 0, "duplicates": 0, "dlq_routed": 0, "checkpoint": self.health_snapshot()}

        counts = ingest_firestore_outbox_batch(core_conn, docs)
        last_occ, last_eid = _doc_sort_key(docs[-1])
        next_cp = RelayCheckpoint(
            last_occurred_at=last_occ or self.checkpoint.last_occurred_at,
            last_event_id=last_eid or self.checkpoint.last_event_id,
            last_synced_at=datetime.now(timezone.utc).isoformat(),
            total_inserted=self.checkpoint.total_inserted + counts["inserted"],
            total_duplicates=self.checkpoint.total_duplicates + counts["duplicates"],
            total_dlq_routed=self.checkpoint.total_dlq_routed + counts["dlq_routed"],
        )
        # Persist checkpoint ONLY AFTER ingest_firestore_outbox_batch commits.
        if self._persist_checkpoint:
            save_checkpoint_pg(core_conn, self.relay_name, next_cp)
        self.checkpoint = next_cp
        return {"fetched": len(docs), **counts, "checkpoint": self.health_snapshot()}

    def health_snapshot(self) -> dict[str, Any]:
        return {
            "relayName": self.relay_name,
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
