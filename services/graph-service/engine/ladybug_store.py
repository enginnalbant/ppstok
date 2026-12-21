"""Single-Writer LadybugDB / Property-Graph Store (delegates I/O to snapshot_io)."""
from __future__ import annotations

import hashlib
import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.snapshot_io import init_ladybug, load_snapshot, save_snapshot, sync_node_to_ladybug
from schema.cypher_schema import NODE_LABELS, RELATIONSHIP_TYPES


class LadybugGraphStore:
    def __init__(self, db_path: str, snapshot_path: str) -> None:
        self._lock = threading.RLock()
        self._db_path = db_path
        self._snapshot_path = Path(snapshot_path)
        self._lb_db, self._lb_conn, self._engine_mode, self._engine_fallback_reason = init_ladybug(db_path)
        self._nodes, self._edges, self._processed_events, self._processed_keys = load_snapshot(self._snapshot_path)

    def _validate_node(self, node: dict[str, Any]) -> dict[str, Any]:
        label = str(node.get("label", ""))
        if label not in NODE_LABELS:
            raise ValueError(f"Unsupported node label: {label}")
        source_id = str(node.get("source_id", "")).strip()
        if not source_id:
            raise ValueError("Graph node must carry Core DB source_id (Guide §4.3)")
        raw_version = node.get("source_version", 1)
        if isinstance(raw_version, bool) or not isinstance(raw_version, int) or raw_version < 1:
            raise ValueError(f"Invalid node source_version: {raw_version!r}")
        return {
            "id": str(node.get("id") or f"{label.upper()}-{source_id}"),
            "label": label,
            "source_id": source_id,
            "source_system": str(node.get("source_system") or "CORE"),
            "name": str(node.get("name") or source_id),
            "metadata": node.get("metadata") or {},
            "last_synced_at": str(node.get("last_synced_at") or datetime.now(timezone.utc).isoformat()),
            "source_version": raw_version,
        }

    def upsert_batch(
        self,
        nodes: list[dict[str, Any]],
        edges: list[dict[str, Any]],
        event_id: str | None = None,
        idempotency_key: str | None = None,
    ) -> dict[str, Any]:
        with self._lock:
            if (event_id and event_id in self._processed_events) or (
                idempotency_key and idempotency_key in self._processed_keys
            ):
                return {"status": "duplicate_skipped", "event_id": event_id, "idempotency_key": idempotency_key}
            upserted_nodes = stale_nodes_skipped = 0
            for raw_node in nodes:
                clean = self._validate_node(raw_node)
                existing = self._nodes.get(clean["id"])
                if existing is not None and int(clean["source_version"]) < int(existing.get("source_version", 1)):
                    stale_nodes_skipped += 1
                    continue
                self._nodes[clean["id"]] = clean
                upserted_nodes += 1
                sync_node_to_ladybug(self._lb_conn, clean)
            upserted_edges = 0
            for raw_edge in edges:
                rel_type = str(raw_edge.get("type", ""))
                if rel_type not in RELATIONSHIP_TYPES:
                    raise ValueError(f"Unsupported relationship type: {rel_type}")
                src, dst = str(raw_edge.get("source", "")), str(raw_edge.get("target", ""))
                if not src or not dst:
                    continue
                edge_key = f"{src}|{rel_type}|{dst}"
                self._edges[edge_key] = {
                    "id": edge_key, "source": src, "target": dst, "type": rel_type,
                    "event_id": event_id or str(raw_edge.get("event_id") or ""),
                    "weight": float(raw_edge.get("weight") or 1.0),
                    "metadata": raw_edge.get("metadata") or {},
                    "last_synced_at": datetime.now(timezone.utc).isoformat(),
                }
                upserted_edges += 1
            if event_id:
                self._processed_events.add(event_id)
            if idempotency_key:
                self._processed_keys.add(idempotency_key)
            save_snapshot(self._snapshot_path, self._engine_mode, self._nodes, self._edges, self._processed_events, self._processed_keys)
            return {"status": "applied", "upserted_nodes": upserted_nodes, "stale_nodes_skipped": stale_nodes_skipped, "upserted_edges": upserted_edges, "event_id": event_id, "idempotency_key": idempotency_key}

    def compute_fingerprint(self) -> str:
        with self._lock:
            canonical_nodes = [{"id": n["id"], "label": n["label"], "source_id": n["source_id"], "source_version": n["source_version"], "name": n["name"]} for _, n in sorted(self._nodes.items())]
            canonical_edges = [{"id": e["id"], "source": e["source"], "target": e["target"], "type": e["type"]} for _, e in sorted(self._edges.items())]
            return hashlib.sha256(json.dumps({"nodes": canonical_nodes, "edges": canonical_edges}, sort_keys=True).encode("utf-8")).hexdigest()

    def verify_integrity(self) -> dict[str, Any]:
        with self._lock:
            invalid_nodes = [nid for nid, n in self._nodes.items() if n.get("label") not in NODE_LABELS or not str(n.get("source_id", "")).strip() or int(n.get("source_version", 0)) < 1]
            invalid_edges = [eid for eid, e in self._edges.items() if e.get("type") not in RELATIONSHIP_TYPES]
            orphan_edges = [eid for eid, e in self._edges.items() if e.get("source") not in self._nodes or e.get("target") not in self._nodes]
            return {"verified": not (invalid_nodes or orphan_edges or invalid_edges), "node_count": len(self._nodes), "edge_count": len(self._edges), "invalid_nodes": invalid_nodes, "orphan_edges": orphan_edges, "invalid_edges": invalid_edges, "fingerprint": self.compute_fingerprint()}

    def rebuild(self, nodes: list[dict[str, Any]], edges: list[dict[str, Any]]) -> dict[str, Any]:
        with self._lock:
            self._nodes.clear()
            self._edges.clear()
            self._processed_events.clear()
            self._processed_keys.clear()
            return {**self.upsert_batch(nodes, edges, event_id=None), "status": "rebuilt"}

    def rebuild_and_verify(self, nodes: list[dict[str, Any]], edges: list[dict[str, Any]]) -> dict[str, Any]:
        with self._lock:
            return {**self.rebuild(nodes, edges), **self.verify_integrity(), "status": "rebuilt"}

    def get_neighbors(self, node_id: str) -> dict[str, Any]:
        with self._lock:
            center = self._nodes.get(node_id)
            if not center:
                return {"found": False, "node": None, "neighbors": [], "edges": []}
            rel_edges = [e for e in self._edges.values() if e["source"] == node_id or e["target"] == node_id]
            neighbor_ids = {e["target"] if e["source"] == node_id else e["source"] for e in rel_edges}
            return {"found": True, "node": center, "neighbors": [self._nodes[nid] for nid in neighbor_ids if nid in self._nodes], "edges": rel_edges}

    def get_product_impact(self, product_id: str) -> dict[str, Any]:
        with self._lock:
            key = product_id if product_id in self._nodes else f"PRODUCT-{product_id}"
            hop1 = self.get_neighbors(key)
            if not hop1["found"]:
                return {"found": False, "product_id": key, "suppliers": [], "orders": [], "subcontractors": [], "warehouses": []}
            return {
                "found": True, "product": hop1["node"],
                "suppliers": [n for n in hop1["neighbors"] if n["label"] == "Supplier"],
                "orders": [n for n in hop1["neighbors"] if n["label"] in ("PurchaseOrder", "PurchaseRequest", "SupplierQuote")],
                "subcontractors": [n for n in hop1["neighbors"] if n["label"] in ("Subcontractor", "SubcontractOrder")],
                "warehouses": [n for n in hop1["neighbors"] if n["label"] == "Warehouse"],
                "edge_count": len(hop1["edges"]),
            }

    def stats(self) -> dict[str, Any]:
        with self._lock:
            by_label: dict[str, int] = {}
            for n in self._nodes.values():
                by_label[n["label"]] = by_label.get(n["label"], 0) + 1
            return {"engine_mode": self._engine_mode, "engine_fallback_reason": self._engine_fallback_reason, "db_path": self._db_path, "node_count": len(self._nodes), "edge_count": len(self._edges), "processed_events": len(self._processed_events), "processed_keys": len(self._processed_keys), "nodes_by_label": by_label, "supported_labels": list(NODE_LABELS), "supported_relationships": list(RELATIONSHIP_TYPES)}
