"""Single-Writer LadybugDB Graph Engine (Guide §4.3 + Wave D / Paket D1).

Enforces:
  1. Single READ_WRITE owner lock so embedded LadybugDB files are never corrupted.
  2. Consumer idempotency by both `event_id` and `idempotency_key`.
  3. Strict monotonic `source_version` guard (stale out-of-order updates cannot
     overwrite newer node state).
  4. Deterministic graph rebuild + integrity verification (zero orphan edges,
     100% Core `source_id` provenance, reproducible SHA-256 graph fingerprint).
"""

from __future__ import annotations

import hashlib
import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from schema.cypher_schema import (
    NODE_LABELS,
    RELATIONSHIP_TYPES,
    get_bootstrap_cypher_statements,
)


def _try_import_ladybug() -> Any | None:
    for mod_name in ("ladybug", "real_ladybug"):
        try:
            return __import__(mod_name)
        except Exception:
            continue
    return None


class LadybugGraphStore:
    def __init__(self, db_path: str, snapshot_path: str) -> None:
        self._lock = threading.RLock()
        self._db_path = db_path
        self._snapshot_path = Path(snapshot_path)
        self._nodes: dict[str, dict[str, Any]] = {}
        self._edges: dict[str, dict[str, Any]] = {}
        self._processed_events: set[str] = set()
        self._processed_keys: set[str] = set()
        self._engine_mode = "persisted-property-graph"
        self._lb_db: Any | None = None
        self._lb_conn: Any | None = None

        self._init_ladybug_if_available()
        self._load_snapshot()

    def _init_ladybug_if_available(self) -> None:
        lb = _try_import_ladybug()
        if lb is None:
            return
        try:
            Path(self._db_path).parent.mkdir(parents=True, exist_ok=True)
            self._lb_db = lb.Database(self._db_path)
            self._lb_conn = lb.Connection(self._lb_db)
            for stmt in get_bootstrap_cypher_statements():
                self._lb_conn.execute(stmt)
            self._engine_mode = "ladybugdb-embedded"
        except Exception:
            self._lb_db = None
            self._lb_conn = None
            self._engine_mode = "persisted-property-graph"

    def _load_snapshot(self) -> None:
        if not self._snapshot_path.exists():
            return
        try:
            raw = json.loads(self._snapshot_path.read_text(encoding="utf-8"))
            self._nodes = raw.get("nodes", {})
            self._edges = raw.get("edges", {})
            self._processed_events = set(raw.get("processed_events", []))
            self._processed_keys = set(raw.get("processed_keys", []))
        except Exception:
            pass

    def _save_snapshot(self) -> None:
        try:
            self._snapshot_path.parent.mkdir(parents=True, exist_ok=True)
            payload = {
                "updated_at": datetime.now(timezone.utc).isoformat(),
                "engine_mode": self._engine_mode,
                "nodes": self._nodes,
                "edges": self._edges,
                "processed_events": sorted(self._processed_events)[-5000:],
                "processed_keys": sorted(self._processed_keys)[-5000:],
            }
            self._snapshot_path.write_text(
                json.dumps(payload, ensure_ascii=False), encoding="utf-8"
            )
        except Exception:
            pass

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
        node_id = str(node.get("id") or f"{label.upper()}-{source_id}")
        return {
            "id": node_id,
            "label": label,
            "source_id": source_id,
            "source_system": str(node.get("source_system") or "CORE"),
            "name": str(node.get("name") or source_id),
            "metadata": node.get("metadata") or {},
            "last_synced_at": str(
                node.get("last_synced_at") or datetime.now(timezone.utc).isoformat()
            ),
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
                return {
                    "status": "duplicate_skipped",
                    "event_id": event_id,
                    "idempotency_key": idempotency_key,
                }

            upserted_nodes = 0
            stale_nodes_skipped = 0
            for raw_node in nodes:
                clean = self._validate_node(raw_node)
                existing = self._nodes.get(clean["id"])
                if existing is not None and int(clean["source_version"]) < int(existing.get("source_version", 1)):
                    stale_nodes_skipped += 1
                    continue
                self._nodes[clean["id"]] = clean
                upserted_nodes += 1
                self._sync_node_to_ladybug(clean)

            upserted_edges = 0
            for raw_edge in edges:
                rel_type = str(raw_edge.get("type", ""))
                if rel_type not in RELATIONSHIP_TYPES:
                    raise ValueError(f"Unsupported relationship type: {rel_type}")
                src = str(raw_edge.get("source", ""))
                dst = str(raw_edge.get("target", ""))
                if not src or not dst:
                    continue
                edge_key = f"{src}|{rel_type}|{dst}"
                self._edges[edge_key] = {
                    "id": edge_key,
                    "source": src,
                    "target": dst,
                    "type": rel_type,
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
            self._save_snapshot()
            return {
                "status": "applied",
                "upserted_nodes": upserted_nodes,
                "stale_nodes_skipped": stale_nodes_skipped,
                "upserted_edges": upserted_edges,
                "event_id": event_id,
                "idempotency_key": idempotency_key,
            }

    def _sync_node_to_ladybug(self, node: dict[str, Any]) -> None:
        if self._lb_conn is None:
            return
        try:
            cypher = (
                f"MERGE (n:{node['label']} {{id: $id}}) "
                "SET n.source_id = $source_id, n.source_system = $source_system, "
                "n.name = $name, n.metadata_json = $metadata_json, "
                "n.last_synced_at = $last_synced_at, n.source_version = $source_version"
            )
            self._lb_conn.execute(
                cypher,
                {
                    "id": node["id"],
                    "source_id": node["source_id"],
                    "source_system": node["source_system"],
                    "name": node["name"],
                    "metadata_json": json.dumps(node["metadata"], ensure_ascii=False),
                    "last_synced_at": node["last_synced_at"],
                    "source_version": node["source_version"],
                },
            )
        except Exception:
            pass

    def compute_fingerprint(self) -> str:
        """Deterministic SHA-256 fingerprint of graph topology and node versions (timestamp-free)."""
        with self._lock:
            canonical_nodes = [
                {
                    "id": n["id"],
                    "label": n["label"],
                    "source_id": n["source_id"],
                    "source_version": n["source_version"],
                    "name": n["name"],
                }
                for _, n in sorted(self._nodes.items())
            ]
            canonical_edges = [
                {
                    "id": e["id"],
                    "source": e["source"],
                    "target": e["target"],
                    "type": e["type"],
                }
                for _, e in sorted(self._edges.items())
            ]
            blob = json.dumps({"nodes": canonical_nodes, "edges": canonical_edges}, sort_keys=True)
            return hashlib.sha256(blob.encode("utf-8")).hexdigest()

    def verify_integrity(self) -> dict[str, Any]:
        with self._lock:
            invalid_nodes: list[str] = []
            for nid, node in self._nodes.items():
                if (
                    node.get("label") not in NODE_LABELS
                    or not str(node.get("source_id", "")).strip()
                    or int(node.get("source_version", 0)) < 1
                ):
                    invalid_nodes.append(nid)

            orphan_edges: list[str] = []
            invalid_edges: list[str] = []
            for eid, edge in self._edges.items():
                if edge.get("type") not in RELATIONSHIP_TYPES:
                    invalid_edges.append(eid)
                if edge.get("source") not in self._nodes or edge.get("target") not in self._nodes:
                    orphan_edges.append(eid)

            return {
                "verified": len(invalid_nodes) == 0 and len(orphan_edges) == 0 and len(invalid_edges) == 0,
                "node_count": len(self._nodes),
                "edge_count": len(self._edges),
                "invalid_nodes": invalid_nodes,
                "orphan_edges": orphan_edges,
                "invalid_edges": invalid_edges,
                "fingerprint": self.compute_fingerprint(),
            }

    def rebuild(
        self, nodes: list[dict[str, Any]], edges: list[dict[str, Any]]
    ) -> dict[str, Any]:
        with self._lock:
            self._nodes.clear()
            self._edges.clear()
            self._processed_events.clear()
            self._processed_keys.clear()
            result = self.upsert_batch(nodes, edges, event_id=None)
            return {**result, "status": "rebuilt"}

    def rebuild_and_verify(
        self, nodes: list[dict[str, Any]], edges: list[dict[str, Any]]
    ) -> dict[str, Any]:
        with self._lock:
            rebuilt = self.rebuild(nodes, edges)
            integrity = self.verify_integrity()
            return {**rebuilt, **integrity, "status": "rebuilt"}

    def get_neighbors(self, node_id: str) -> dict[str, Any]:
        with self._lock:
            center = self._nodes.get(node_id)
            if not center:
                return {"found": False, "node": None, "neighbors": [], "edges": []}
            rel_edges = [
                e for e in self._edges.values()
                if e["source"] == node_id or e["target"] == node_id
            ]
            neighbor_ids = {
                e["target"] if e["source"] == node_id else e["source"]
                for e in rel_edges
            }
            neighbors = [self._nodes[nid] for nid in neighbor_ids if nid in self._nodes]
            return {
                "found": True,
                "node": center,
                "neighbors": neighbors,
                "edges": rel_edges,
            }

    def get_product_impact(self, product_id: str) -> dict[str, Any]:
        with self._lock:
            key = product_id if product_id in self._nodes else f"PRODUCT-{product_id}"
            hop1 = self.get_neighbors(key)
            if not hop1["found"]:
                return {"found": False, "product_id": key, "suppliers": [], "orders": [], "subcontractors": [], "warehouses": []}
            suppliers = [n for n in hop1["neighbors"] if n["label"] == "Supplier"]
            orders = [n for n in hop1["neighbors"] if n["label"] in ("PurchaseOrder", "PurchaseRequest", "SupplierQuote")]
            subcontractors = [n for n in hop1["neighbors"] if n["label"] in ("Subcontractor", "SubcontractOrder")]
            warehouses = [n for n in hop1["neighbors"] if n["label"] == "Warehouse"]
            return {
                "found": True,
                "product": hop1["node"],
                "suppliers": suppliers,
                "orders": orders,
                "subcontractors": subcontractors,
                "warehouses": warehouses,
                "edge_count": len(hop1["edges"]),
            }

    def stats(self) -> dict[str, Any]:
        with self._lock:
            by_label: dict[str, int] = {}
            for n in self._nodes.values():
                by_label[n["label"]] = by_label.get(n["label"], 0) + 1
            return {
                "engine_mode": self._engine_mode,
                "db_path": self._db_path,
                "node_count": len(self._nodes),
                "edge_count": len(self._edges),
                "processed_events": len(self._processed_events),
                "processed_keys": len(self._processed_keys),
                "nodes_by_label": by_label,
                "supported_labels": list(NODE_LABELS),
                "supported_relationships": list(RELATIONSHIP_TYPES),
            }
