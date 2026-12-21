"""Snapshot I/O & optional embedded LadybugDB binding helpers for graph-service."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from schema.cypher_schema import get_bootstrap_cypher_statements


def try_import_ladybug() -> Any | None:
    for mod_name in ("ladybug", "real_ladybug"):
        try:
            return __import__(mod_name)
        except Exception:
            continue
    return None


def init_ladybug(db_path: str) -> tuple[Any | None, Any | None, str]:
    lb = try_import_ladybug()
    if lb is None:
        return None, None, "persisted-property-graph"
    try:
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        db = lb.Database(db_path)
        conn = lb.Connection(db)
        for stmt in get_bootstrap_cypher_statements():
            conn.execute(stmt)
        return db, conn, "ladybugdb-embedded"
    except Exception:
        return None, None, "persisted-property-graph"


def load_snapshot(path: Path) -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]], set[str], set[str]]:
    if not path.exists():
        return {}, {}, set(), set()
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        return (
            raw.get("nodes", {}),
            raw.get("edges", {}),
            set(raw.get("processed_events", [])),
            set(raw.get("processed_keys", [])),
        )
    except Exception:
        return {}, {}, set(), set()


def save_snapshot(
    path: Path,
    engine_mode: str,
    nodes: dict[str, dict[str, Any]],
    edges: dict[str, dict[str, Any]],
    processed_events: set[str],
    processed_keys: set[str],
) -> None:
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "engine_mode": engine_mode,
            "nodes": nodes,
            "edges": edges,
            "processed_events": sorted(processed_events)[-5000:],
            "processed_keys": sorted(processed_keys)[-5000:],
        }
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        tmp.replace(path)
    except Exception:
        pass


def sync_node_to_ladybug(conn: Any | None, node: dict[str, Any]) -> None:
    if conn is None:
        return
    try:
        cypher = (
            f"MERGE (n:{node['label']} {{id: $id}}) "
            "SET n.source_id = $source_id, n.source_system = $source_system, "
            "n.name = $name, n.metadata_json = $metadata_json, "
            "n.last_synced_at = $last_synced_at, n.source_version = $source_version"
        )
        conn.execute(cypher, {
            "id": node["id"],
            "source_id": node["source_id"],
            "source_system": node["source_system"],
            "name": node["name"],
            "metadata_json": json.dumps(node["metadata"], ensure_ascii=False),
            "last_synced_at": node["last_synced_at"],
            "source_version": node["source_version"],
        })
    except Exception:
        pass
