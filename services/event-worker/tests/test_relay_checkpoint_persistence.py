"""Tests for G-03: Persistent RelayCheckpoint & compound (occurred_at, event_id) cursor."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path
from typing import Any
from unittest.mock import patch

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "services" / "event-worker"))

from handlers.firestore_relay import FirestoreOutboxRelay, RelayCheckpoint


class _FakeCursor:
    def __init__(self, store: dict[str, RelayCheckpoint]) -> None:
        self._store = store
        self._row: tuple[Any, ...] | None = None

    def __enter__(self) -> "_FakeCursor":
        return self

    def __exit__(self, *_: Any) -> None:
        return None

    def execute(self, sql: str, params: tuple[Any, ...] = ()) -> None:
        if "SELECT last_occurred_at" in sql:
            cp = self._store.get(params[0])
            self._row = (cp.last_occurred_at, cp.last_event_id, cp.last_synced_at, cp.total_inserted, cp.total_duplicates, cp.total_dlq_routed) if cp else None
        elif "INSERT INTO relay_checkpoints" in sql:
            name, occ, eid, synced, ins, dup, dlq = params
            self._store[name] = RelayCheckpoint(occ, eid, synced, ins, dup, dlq)

    def fetchone(self) -> tuple[Any, ...] | None:
        return self._row


class _FakeConn:
    def __init__(self, store: dict[str, RelayCheckpoint]) -> None:
        self._store = store
        self.commits = 0

    def cursor(self) -> _FakeCursor:
        return _FakeCursor(self._store)

    def commit(self) -> None:
        self.commits += 1


class TestRelayCheckpointPersistence(unittest.TestCase):
    def test_compound_cursor_handles_timestamp_ties_and_restart(self) -> None:
        db_store: dict[str, RelayCheckpoint] = {}
        conn = _FakeConn(db_store)
        all_docs = [
            {"eventId": "evt_02", "occurredAt": "2026-12-22T10:00:00Z"},
            {"eventId": "evt_01", "occurredAt": "2026-12-22T10:00:00Z"},
            {"eventId": "evt_03", "occurredAt": "2026-12-22T10:00:00Z"},
        ]

        def fetch_batch(cursor_occ: str | None, limit: int) -> list[dict[str, Any]]:
            if not cursor_occ:
                return all_docs[:2]
            return [d for d in all_docs if d["occurredAt"] >= cursor_occ]

        with patch("handlers.firestore_relay.ingest_firestore_outbox_batch", side_effect=lambda _c, batch: {"inserted": len(batch), "duplicates": 0, "dlq_routed": 0}):
            relay1 = FirestoreOutboxRelay(fetch_batch, batch_size=2, persist_checkpoint=True)
            res1 = relay1.relay_once(conn)
            self.assertEqual(res1["fetched"], 2)
            self.assertEqual(res1["checkpoint"]["lastEventId"], "evt_02")

            # Simulate process restart with new relay reading persisted checkpoint
            relay2 = FirestoreOutboxRelay(fetch_batch, batch_size=10, persist_checkpoint=True)
            res2 = relay2.relay_once(conn)
            self.assertEqual(res2["fetched"], 1)
            self.assertEqual(res2["checkpoint"]["lastEventId"], "evt_03")
            self.assertEqual(res2["checkpoint"]["totalInserted"], 3)

            # Re-running with same data yields zero new events
            res3 = relay2.relay_once(conn)
            self.assertEqual(res3["fetched"], 0)

    def test_checkpoint_not_advanced_when_ingest_raises(self) -> None:
        db_store: dict[str, RelayCheckpoint] = {}
        conn = _FakeConn(db_store)
        relay = FirestoreOutboxRelay(lambda _c, _l: [{"eventId": "evt_boom", "occurredAt": "2026-12-22T10:00:00Z"}], persist_checkpoint=True)
        with patch("handlers.firestore_relay.ingest_firestore_outbox_batch", side_effect=RuntimeError("pg down")):
            with self.assertRaises(RuntimeError):
                relay.relay_once(conn)
        self.assertIsNone(relay.checkpoint.last_event_id)
        self.assertNotIn("firestore_outbox", db_store)


if __name__ == "__main__":
    unittest.main()
