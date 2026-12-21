"""Wave D / Paket D1 Verification Tests (stdlib unittest — zero external deps).

Covers:
  1. Versioned event envelope normalization (Firestore camelCase + PG snake_case)
     and PermanentEnvelopeError classification.
  2. Firestore -> PG bridge idempotency, consumer receipts, and monotonic
     source_version stock projection across Receive + all 6 lifecycle events.
  3. Exponential backoff schedule & DLQ routing (transient exhaustion vs permanent).
  4. LadybugGraphStore monotonic source_version guard, multi-warehouse transfer
     edges, and deterministic rebuild_and_verify + orphan edge detection.
"""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "services" / "event-worker"))
sys.path.insert(0, str(REPO_ROOT / "services" / "graph-service"))

from fake_pg_helpers import FakePgConn, firestore_stock_event as _firestore_stock_event
from handlers.envelope import PermanentEnvelopeError, normalize_outbox_envelope
from handlers.event_router import build_graph_projection
from handlers.firestore_bridge import (
    apply_stock_projection_pg,
    evaluate_stock_projection_transition,
    ingest_firestore_outbox_batch,
)
from handlers.retry_policy import classify_failure, compute_backoff_seconds
from engine.ladybug_store import LadybugGraphStore


class TestOutboxBridgeAndGraphD1(unittest.TestCase):
    def test_versioned_envelope_normalization_and_permanent_rejection(self) -> None:
        raw = _firestore_stock_event(
            event_id="evt_rcv_1",
            event_type="StockReceived",
            source_version=2,
            idem="idem_rcv_1",
            payload={"partId": "p1", "productCode": "M10-BOLT", "warehouseId": "WH-A", "quantityDelta": 50, "resultingQty": 50},
        )
        env = normalize_outbox_envelope(raw)
        self.assertEqual(env["event_version"], 1)
        self.assertEqual(env["event_id"], "evt_rcv_1")
        self.assertEqual(env["source_version"], 2)

        with self.assertRaises(PermanentEnvelopeError):
            normalize_outbox_envelope({**raw, "eventVersion": 99})
        with self.assertRaises(PermanentEnvelopeError):
            normalize_outbox_envelope({**raw, "sourceVersion": 0})
        with self.assertRaises(PermanentEnvelopeError):
            normalize_outbox_envelope({**raw, "eventType": "UnknownCustomEvent"})

    def test_firestore_bridge_idempotency_and_monotonic_stock_projection(self) -> None:
        conn = FakePgConn()
        ev_v2 = _firestore_stock_event(
            event_id="evt_1", event_type="StockReceived", source_version=2, idem="k1",
            payload={"inventoryScopeId": "sc1", "partId": "p1", "productCode": "M10", "warehouseId": "WH-A", "locationId": "L1", "quantityDelta": 100, "resultingQty": 100},
        )
        ev_v3 = _firestore_stock_event(
            event_id="evt_2", event_type="StockReserved", source_version=3, idem="k2",
            payload={"inventoryScopeId": "sc1", "partId": "p1", "productCode": "M10", "warehouseId": "WH-A", "locationId": "L1", "movementQty": 25, "quantityDelta": 0, "resultingQty": 100},
        )
        ev_v4 = _firestore_stock_event(
            event_id="evt_3", event_type="StockTransferred", source_version=4, idem="k3",
            payload={"inventoryScopeId": "sc1", "partId": "p1", "productCode": "M10", "warehouseId": "WH-A", "locationId": "L1", "targetWarehouseId": "WH-B", "targetLocationId": "L2", "movementQty": 40, "quantityDelta": 0, "resultingQty": 100},
        )
        ev_v5 = _firestore_stock_event(
            event_id="evt_4", event_type="StockIssued", source_version=5, idem="k4",
            payload={"inventoryScopeId": "sc1", "partId": "p1", "productCode": "M10", "warehouseId": "WH-B", "locationId": "L2", "quantityDelta": -30, "movementQty": 30, "resultingQty": 70},
        )
        ev_stale_v3 = _firestore_stock_event(
            event_id="evt_stale", event_type="StockAdjusted", source_version=3, idem="k_stale",
            payload={"inventoryScopeId": "sc1", "partId": "p1", "productCode": "M10", "warehouseId": "WH-A", "quantityDelta": 999, "resultingQty": 999},
        )
        poison = {"id": "evt_bad", "eventType": "StockReceived", "eventVersion": 99, "payload": "broken"}

        ingest = ingest_firestore_outbox_batch(conn, [ev_v2, ev_v2, ev_v3, ev_v4, ev_v5, ev_stale_v3, poison])
        self.assertEqual(ingest, {"inserted": 5, "duplicates": 1, "dlq_routed": 1})
        self.assertIn("evt_bad", conn.db["dlq"])
        self.assertEqual(conn.db["dlq"]["evt_bad"]["failure_category"], "PERMANENT_VALIDATION")

        with conn.cursor() as cur:
            for raw in (ev_v2, ev_v3, ev_v4, ev_v5):
                res = apply_stock_projection_pg(cur, normalize_outbox_envelope(raw))
                self.assertEqual(res.status, "APPLIED")

            dup_res = apply_stock_projection_pg(cur, normalize_outbox_envelope(ev_v5))
            self.assertEqual(dup_res.status, "DUPLICATE_SKIPPED")

            stale_res = apply_stock_projection_pg(cur, normalize_outbox_envelope(ev_stale_v3))
            self.assertEqual(stale_res.status, "STALE_VERSION_SKIPPED")

        state = conn.db["projection"][("sc1", "p1")]
        self.assertEqual(state["last_source_version"], 5)
        self.assertEqual(state["projected_qty"], 70.0)
        self.assertEqual(state["reserved_qty"], 25.0)
        self.assertEqual(state["last_warehouse_id"], "WH-B")

        # Pure transition check for StockReleased
        rel_env = normalize_outbox_envelope(_firestore_stock_event(
            event_id="evt_rel", event_type="StockReleased", source_version=6, idem="k6",
            payload={"inventoryScopeId": "sc1", "partId": "p1", "productCode": "M10", "movementQty": 10, "resultingQty": 70},
        ))
        decision, next_state = evaluate_stock_projection_transition(state, rel_env)
        self.assertEqual(decision, "APPLIED")
        assert next_state is not None
        self.assertEqual(next_state["reserved_qty"], 15.0)

    def test_exponential_backoff_and_dlq_classification(self) -> None:
        self.assertEqual([compute_backoff_seconds(i, 2.0, 300.0) for i in range(1, 10)], [2.0, 4.0, 8.0, 16.0, 32.0, 64.0, 128.0, 256.0, 300.0])

        now = datetime(2026, 12, 18, 8, 0, 0, tzinfo=timezone.utc)
        d_retry = classify_failure(TimeoutError("graph api timeout"), attempt_count=3, max_attempts=5, now=now)
        self.assertEqual(d_retry.next_status, "FAILED")
        self.assertEqual(d_retry.failure_category, "TRANSIENT_RETRY")
        self.assertEqual(d_retry.backoff_seconds, 8.0)

        d_exhausted = classify_failure(TimeoutError("graph api timeout"), attempt_count=5, max_attempts=5, now=now)
        self.assertEqual(d_exhausted.next_status, "DEAD_LETTER")
        self.assertEqual(d_exhausted.failure_category, "RETRY_EXHAUSTED")

        d_perm = classify_failure(PermanentEnvelopeError("bad event_version"), attempt_count=1, max_attempts=10, now=now)
        self.assertEqual(d_perm.next_status, "DEAD_LETTER")
        self.assertEqual(d_perm.failure_category, "PERMANENT_VALIDATION")

    def test_graph_monotonic_guard_transfer_edges_and_rebuild_verification(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = LadybugGraphStore(f"{tmp}/g.lbug", f"{tmp}/snapshot.json")

            transfer_proj = build_graph_projection(_firestore_stock_event(
                event_id="evt_tr_5", event_type="StockTransferred", source_version=5, idem="idem_tr_5",
                payload={
                    "partId": "p1", "productCode": "SAC-5MM", "productName": "5mm Sac",
                    "warehouseId": "WH-A", "targetWarehouseId": "WH-B", "movementQty": 15, "resultingQty": 85,
                },
            ))
            res1 = store.upsert_batch(
                transfer_proj["nodes"], transfer_proj["edges"],
                event_id=transfer_proj["event_id"], idempotency_key=transfer_proj["idempotency_key"],
            )
            self.assertEqual(res1["status"], "applied")
            self.assertEqual(res1["stale_nodes_skipped"], 0)
            edge_types = {e["type"] for e in transfer_proj["edges"]}
            self.assertIn("MOVED_FROM", edge_types)
            self.assertIn("MOVED_TO", edge_types)

            # Duplicate replay by idempotency_key skipped
            dup = store.upsert_batch(
                transfer_proj["nodes"], transfer_proj["edges"],
                event_id="different_event_id", idempotency_key=transfer_proj["idempotency_key"],
            )
            self.assertEqual(dup["status"], "duplicate_skipped")

            # Stale out-of-order v2 event must not overwrite v5 Product/Warehouse nodes
            stale_proj = build_graph_projection(_firestore_stock_event(
                event_id="evt_old_2", event_type="StockReceived", source_version=2, idem="idem_old_2",
                payload={"partId": "p1", "productCode": "SAC-5MM", "productName": "OLD-NAME", "warehouseId": "WH-A", "quantityDelta": 100},
            ))
            res_stale = store.upsert_batch(
                stale_proj["nodes"], stale_proj["edges"],
                event_id=stale_proj["event_id"], idempotency_key=stale_proj["idempotency_key"],
            )
            self.assertGreaterEqual(res_stale["stale_nodes_skipped"], 2)
            self.assertEqual(store.get_neighbors("PRODUCT-SAC-5MM")["node"]["source_version"], 5)
            self.assertEqual(store.get_neighbors("PRODUCT-SAC-5MM")["node"]["name"], "5mm Sac")

            # Deterministic rebuild & verification
            rebuilt_a = store.rebuild_and_verify(transfer_proj["nodes"], transfer_proj["edges"])
            rebuilt_b = store.rebuild_and_verify(transfer_proj["nodes"], transfer_proj["edges"])
            self.assertTrue(rebuilt_a["verified"])
            self.assertEqual(rebuilt_a["orphan_edges"], [])
            self.assertEqual(rebuilt_a["fingerprint"], rebuilt_b["fingerprint"])

            # Orphan edge detection
            broken = store.rebuild_and_verify(
                transfer_proj["nodes"][:1],
                [{"source": "PRODUCT-SAC-5MM", "target": "WAREHOUSE-MISSING", "type": "STORED_AT"}],
            )
            self.assertFalse(broken["verified"])
            self.assertEqual(len(broken["orphan_edges"]), 1)


if __name__ == "__main__":
    unittest.main()
