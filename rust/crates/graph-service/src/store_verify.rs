//! Integrity verification, SHA-256 topology fingerprinting, rebuild & stats for GraphStore.

use serde_json::{json, Value};
use std::collections::BTreeMap;

use crate::schema::{
    is_valid_node_label, is_valid_relationship_type, NODE_LABELS, RELATIONSHIP_TYPES,
};
use crate::sha256::sha256_hex;
use crate::store::{GraphStore, ENGINE_MODE};

impl GraphStore {
    pub fn compute_fingerprint(&self) -> String {
        let c_nodes: Vec<Value> = self
            .nodes
            .values()
            .map(|n| {
                json!({
                    "id": n.id, "label": n.label, "name": n.name,
                    "source_id": n.source_id, "source_version": n.source_version,
                })
            })
            .collect();
        let c_edges: Vec<Value> = self
            .edges
            .values()
            .map(|e| json!({ "id": e.id, "source": e.source, "target": e.target, "type": e.rel_type }))
            .collect();
        sha256_hex(
            json!({ "edges": c_edges, "nodes": c_nodes })
                .to_string()
                .as_bytes(),
        )
    }

    pub fn verify_integrity(&self) -> Value {
        let invalid_nodes: Vec<&String> = self
            .nodes
            .iter()
            .filter(|(_, n)| {
                !is_valid_node_label(&n.label)
                    || n.source_id.trim().is_empty()
                    || n.source_version < 1
            })
            .map(|(k, _)| k)
            .collect();
        let invalid_edges: Vec<&String> = self
            .edges
            .iter()
            .filter(|(_, e)| !is_valid_relationship_type(&e.rel_type))
            .map(|(k, _)| k)
            .collect();
        let orphan_edges: Vec<&String> = self
            .edges
            .iter()
            .filter(|(_, e)| {
                !self.nodes.contains_key(&e.source) || !self.nodes.contains_key(&e.target)
            })
            .map(|(k, _)| k)
            .collect();
        let verified =
            invalid_nodes.is_empty() && invalid_edges.is_empty() && orphan_edges.is_empty();
        json!({
            "verified": verified, "node_count": self.nodes.len(), "edge_count": self.edges.len(),
            "invalid_nodes": invalid_nodes, "orphan_edges": orphan_edges, "invalid_edges": invalid_edges,
            "fingerprint": self.compute_fingerprint(),
        })
    }

    pub fn rebuild_and_verify(
        &mut self,
        nodes: &[Value],
        edges: &[Value],
    ) -> Result<Value, String> {
        self.nodes.clear();
        self.edges.clear();
        self.processed_events.clear();
        self.processed_keys.clear();
        let mut rebuilt = self.upsert_batch(nodes, edges, None, None)?;
        let integrity = self.verify_integrity();
        if let (Some(dst), Some(src)) = (rebuilt.as_object_mut(), integrity.as_object()) {
            for (k, v) in src {
                dst.insert(k.clone(), v.clone());
            }
            dst.insert("status".into(), json!("rebuilt"));
        }
        Ok(rebuilt)
    }

    pub fn stats(&self) -> Value {
        let mut by_label: BTreeMap<&str, usize> = BTreeMap::new();
        for n in self.nodes.values() {
            *by_label.entry(n.label.as_str()).or_insert(0) += 1;
        }
        json!({
            "engine_mode": ENGINE_MODE, "engineMode": ENGINE_MODE, "db_path": self.db_path,
            "node_count": self.nodes.len(), "edge_count": self.edges.len(),
            "processed_events": self.processed_events.len(), "processed_keys": self.processed_keys.len(),
            "nodes_by_label": by_label, "supported_labels": NODE_LABELS, "supported_relationships": RELATIONSHIP_TYPES,
        })
    }
}
