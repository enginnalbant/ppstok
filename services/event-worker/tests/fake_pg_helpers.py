"""Shared in-memory fake PostgreSQL cursor/connection and event builders for event-worker tests."""
from __future__ import annotations

import json
from typing import Any


class FakePgCursor:
    """In-memory transactional fake simulating Core PG tables for bridge & projection tests."""

    def __init__(self, db: dict[str, Any]) -> None:
        self.db = db
        self.rowcount = 0
        self._last_row: dict[str, Any] | None = None

    def __enter__(self) -> "FakePgCursor":
        return self

    def __exit__(self, *_: Any) -> None:
        return None

    def execute(self, sql: str, params: tuple[Any, ...] = ()) -> None:
        compact = " ".join(sql.split()).upper()
        self.rowcount = 0
        self._last_row = None

        if compact.startswith("INSERT INTO INTEGRATION_OUTBOX_DLQ"):
            event_id = params[0]
            self.db["dlq"][event_id] = {
                "event_id": event_id,
                "failure_category": params[11],
                "last_error": params[12],
                "attempt_count": params[10],
            }
            self.rowcount = 1
        elif compact.startswith("INSERT INTO INTEGRATION_OUTBOX"):
            idem_key = params[7]
            if idem_key in self.db["outbox_by_idem"]:
                self.rowcount = 0
            else:
                self.db["outbox_by_idem"][idem_key] = {
                    "event_id": params[0], "event_version": params[1], "event_type": params[2],
                    "aggregate_type": params[3], "aggregate_id": params[4], "source_system": params[5],
                    "source_version": params[6], "idempotency_key": idem_key, "correlation_id": params[8],
                    "actor": params[9], "payload": json.loads(params[10]), "occurred_at": params[11],
                }
                self.rowcount = 1
        elif compact.startswith("SELECT OUTCOME FROM OUTBOX_CONSUMER_RECEIPTS"):
            consumer, event_id, idem_key = params
            for r in self.db["receipts"]:
                if r["consumer_name"] == consumer and (r["event_id"] == event_id or r["idempotency_key"] == idem_key):
                    self._last_row = {"outcome": r["outcome"]}
                    break
        elif compact.startswith("SELECT INVENTORY_SCOPE_ID, PART_ID"):
            self._last_row = self.db["projection"].get((params[0], params[1]))
        elif compact.startswith("INSERT INTO STOCK_PROJECTION_STATE"):
            key = (params[0], params[1])
            prev = self.db["projection"].get(key)
            if prev is None or int(prev["last_source_version"]) < int(params[3]):
                self.db["projection"][key] = {
                    "inventory_scope_id": params[0], "part_id": params[1], "product_code": params[2],
                    "last_source_version": params[3], "last_event_id": params[4], "projected_qty": params[5],
                    "reserved_qty": params[6], "last_warehouse_id": params[7], "last_location_id": params[8],
                    "last_movement_type": params[9],
                }
                self.rowcount = 1
        elif compact.startswith("INSERT INTO OUTBOX_CONSUMER_RECEIPTS"):
            self.db["receipts"].append({
                "consumer_name": params[0], "event_id": params[1], "idempotency_key": params[2],
                "event_version": params[3], "event_type": params[4], "aggregate_type": params[5],
                "aggregate_id": params[6], "source_version": params[7], "outcome": params[8],
            })
            self.rowcount = 1

    def fetchone(self) -> dict[str, Any] | None:
        return self._last_row


class FakePgConn:
    def __init__(self) -> None:
        self.db: dict[str, Any] = {"outbox_by_idem": {}, "dlq": {}, "receipts": [], "projection": {}}
        self.commits = 0

    def cursor(self, **_: Any) -> FakePgCursor:
        return FakePgCursor(self.db)

    def commit(self) -> None:
        self.commits += 1


def firestore_stock_event(
    *,
    event_id: str,
    event_type: str,
    source_version: int,
    idem: str,
    payload: dict[str, Any],
    event_version: int = 1,
) -> dict[str, Any]:
    return {
        "id": event_id, "eventId": event_id, "eventVersion": event_version,
        "eventType": event_type, "aggregateType": "StockMovement", "aggregateId": f"led_{event_id}",
        "sourceSystem": "CORE_FIRESTORE", "sourceVersion": source_version, "idempotencyKey": idem,
        "correlationId": f"rcpt_{event_id}", "actor": "operator@demo",
        "occurredAt": "2026-12-18T08:00:00Z", "payload": payload,
    }
