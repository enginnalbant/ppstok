//! Single-writer property graph store with idempotency & monotonic version guards.

use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;

use crate::schema::{is_valid_node_label, is_valid_relationship_type};
use crate::sha256::now_iso_utc;
use crate::snapshot::{load_snapshot, save_snapshot, GraphEdge, GraphNode};

pub const ENGINE_MODE: &str = "property_graph_fallback";

pub struct GraphStore {
    pub db_path: String,
    snapshot_path: PathBuf,
    pub nodes: BTreeMap<String, GraphNode>,
    pub edges: BTreeMap<String, GraphEdge>,
    pub processed_events: BTreeSet<String>,
    pub processed_keys: BTreeSet<String>,
}

impl GraphStore {
    pub fn open(db_path: String, snapshot_path: String) -> Self {
        let snap_path = PathBuf::from(snapshot_path);
        let snap = load_snapshot(&snap_path);
        Self {
            db_path,
            snapshot_path: snap_path,
            nodes: snap.nodes,
            edges: snap.edges,
            processed_events: snap.processed_events,
            processed_keys: snap.processed_keys,
        }
    }

    fn validate_node(raw: &Value) -> Result<GraphNode, String> {
        let label = raw
            .get("label")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        if !is_valid_node_label(&label) {
            return Err(format!("Unsupported node label: {label}"));
        }
        let source_id = raw
            .get("source_id")
            .and_then(Value::as_str)
            .unwrap_or("")
            .trim()
            .to_string();
        if source_id.is_empty() {
            return Err("Graph node must carry Core DB source_id (Guide §4.3)".into());
        }
        let version = match raw.get("source_version") {
            None => 1,
            Some(v) if v.is_boolean() => return Err(format!("Invalid node source_version: {v}")),
            Some(v) => v
                .as_i64()
                .ok_or_else(|| format!("Invalid node source_version: {v}"))?,
        };
        if version < 1 {
            return Err(format!("Invalid node source_version: {version}"));
        }
        let id = raw
            .get("id")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
            .unwrap_or_else(|| format!("{}-{source_id}", label.to_uppercase()));
        Ok(GraphNode {
            id,
            label,
            source_system: raw
                .get("source_system")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .unwrap_or("CORE")
                .into(),
            name: raw
                .get("name")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .unwrap_or(&source_id)
                .into(),
            source_id,
            metadata: raw.get("metadata").cloned().unwrap_or_else(|| json!({})),
            last_synced_at: raw
                .get("last_synced_at")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(ToString::to_string)
                .unwrap_or_else(now_iso_utc),
            source_version: version,
        })
    }

    pub fn upsert_batch(
        &mut self,
        nodes: &[Value],
        edges: &[Value],
        event_id: Option<&str>,
        idempotency_key: Option<&str>,
    ) -> Result<Value, String> {
        if event_id.is_some_and(|e| self.processed_events.contains(e))
            || idempotency_key.is_some_and(|k| self.processed_keys.contains(k))
        {
            return Ok(
                json!({ "status": "duplicate_skipped", "event_id": event_id, "idempotency_key": idempotency_key }),
            );
        }
        let (mut upserted_nodes, mut stale_skipped) = (0usize, 0usize);
        for raw in nodes {
            let clean = Self::validate_node(raw)?;
            if self
                .nodes
                .get(&clean.id)
                .is_some_and(|p| clean.source_version < p.source_version)
            {
                stale_skipped += 1;
                continue;
            }
            self.nodes.insert(clean.id.clone(), clean);
            upserted_nodes += 1;
        }
        let mut upserted_edges = 0usize;
        for raw in edges {
            let rel_type = raw
                .get("type")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            if !is_valid_relationship_type(&rel_type) {
                return Err(format!("Unsupported relationship type: {rel_type}"));
            }
            let src = raw
                .get("source")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            let dst = raw
                .get("target")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            if src.is_empty() || dst.is_empty() {
                continue;
            }
            let edge_key = format!("{src}|{rel_type}|{dst}");
            self.edges.insert(
                edge_key.clone(),
                GraphEdge {
                    id: edge_key,
                    source: src,
                    target: dst,
                    rel_type,
                    event_id: event_id.map(ToString::to_string).unwrap_or_else(|| {
                        raw.get("event_id")
                            .and_then(Value::as_str)
                            .unwrap_or("")
                            .into()
                    }),
                    weight: raw.get("weight").and_then(Value::as_f64).unwrap_or(1.0),
                    metadata: raw.get("metadata").cloned().unwrap_or_else(|| json!({})),
                    last_synced_at: now_iso_utc(),
                },
            );
            upserted_edges += 1;
        }
        if let Some(ev) = event_id {
            self.processed_events.insert(ev.to_string());
        }
        if let Some(ik) = idempotency_key {
            self.processed_keys.insert(ik.to_string());
        }
        save_snapshot(
            &self.snapshot_path,
            ENGINE_MODE,
            &self.nodes,
            &self.edges,
            &self.processed_events,
            &self.processed_keys,
        );
        Ok(json!({
            "status": "applied", "upserted_nodes": upserted_nodes,
            "stale_nodes_skipped": stale_skipped, "upserted_edges": upserted_edges,
            "event_id": event_id, "idempotency_key": idempotency_key,
        }))
    }
}
