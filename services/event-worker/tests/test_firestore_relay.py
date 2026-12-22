"""Wave 3 Remediation Tests: FirestoreOutboxRelay checkpoint & crash-safe idempotency."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path
from typing import Any

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from handlers.firestore_relay import FirestoreOutboxRelay  # noqa: E402


class _FakeCursor:
    def __init__(self, seen_keys: set[str], dlq: list[str]) -> None:
        self._seen_keys = seen_keys
        self._dlq = dlq
        self.rowcount = 0

    def __enter__(self) -> _FakeCursor:
        return self

    def __exit__(self, *args: Any) -> None:
        return None

    def execute(self, sql: str, params: tuple[Any, ...]) -> None:
        if "INSERT INTO integration_outbox_dlq" in sql:
            self._dlq.append(str(params[0]))
            self.rowcount = 1
        elif "INSERT INTO integration_outbox" in sql:
            idem_key = str(params[7])
            if idem_key in self._seen_keys:
                self.rowcount = 0
            else:
                self._seen_keys.add(idem_key)
                self.rowcount = 1


class _FakeConn:
    def __init__(self) -> None:
        self.seen_keys: set[str] = set()
        self.dlq: list[str] = []
        self.commits = 0

    def cursor(self) -> _FakeCursor:
        return _FakeCursor(self.seen_keys, self.dlq)

    def commit(self) -> None:
        self.commits += 1


class TestFirestoreOutboxRelay(unittest.TestCase):
    def test_relay_ingests_idempotently_and_advances_checkpoint(self) -> None:
        docs = [
            {
                "eventId": "evt_1",
                "eventVersion": 1,
                "eventType": "StockReceived",
                "aggregateType": "StockMovement",
                "aggregateId": "agg_1",
                "sourceSystem": "CORE_FIRESTORE",
                "sourceVersion": 1,
                "idempotencyKey": "idem_1",
                "correlationId": "corr_1",
                "actor": "tester",
                "occurredAt": "2026-12-21T10:00:00Z",
                "payload": {"partId": "P1", "quantity": 10},
            },
            {
                "eventId": "evt_bad",
                "eventType": "UNKNOWN_INVALID_TYPE",
                "occurredAt": "2026-12-21T10:01:00Z",
            },
        ]
        conn = _FakeConn()
        relay = FirestoreOutboxRelay(lambda cursor, limit: docs, batch_size=50)

        first = relay.relay_once(conn)
        self.assertEqual(first["inserted"], 1)
        self.assertEqual(first["duplicates"], 0)
        self.assertEqual(first["dlq_routed"], 1)
        self.assertEqual(relay.checkpoint.last_event_id, "evt_bad")

        # Same relay: compound cursor (occurred_at, event_id) skips already-checkpointed batch
        second = relay.relay_once(conn)
        self.assertEqual(second["fetched"], 0)
        self.assertEqual(second["inserted"], 0)

        # Simulate crash-window re-read from a fresh relay without checkpoint -> 0 new inserts, 1 duplicate
        replay_relay = FirestoreOutboxRelay(lambda cursor, limit: docs, batch_size=50)
        replay = replay_relay.relay_once(conn)
        self.assertEqual(replay["inserted"], 0)
        self.assertEqual(replay["duplicates"], 1)


if __name__ == "__main__":
    unittest.main()
