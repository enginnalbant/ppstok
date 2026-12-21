//! Data models & atomic snapshot persistence for graph-service.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::Path;

use crate::sha256::now_iso_utc;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphNode {
    pub id: String,
    pub label: String,
    pub source_id: String,
    pub source_system: String,
    pub name: String,
    #[serde(default)]
    pub metadata: Value,
    pub last_synced_at: String,
    pub source_version: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphEdge {
    pub id: String,
    pub source: String,
    pub target: String,
    #[serde(rename = "type")]
    pub rel_type: String,
    #[serde(default)]
    pub event_id: String,
    #[serde(default = "default_weight")]
    pub weight: f64,
    #[serde(default)]
    pub metadata: Value,
    pub last_synced_at: String,
}

fn default_weight() -> f64 {
    1.0
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct GraphSnapshot {
    pub updated_at: String,
    pub engine_mode: String,
    #[serde(default)]
    pub nodes: BTreeMap<String, GraphNode>,
    #[serde(default)]
    pub edges: BTreeMap<String, GraphEdge>,
    #[serde(default)]
    pub processed_events: BTreeSet<String>,
    #[serde(default)]
    pub processed_keys: BTreeSet<String>,
}

pub fn load_snapshot(path: &Path) -> GraphSnapshot {
    fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str::<GraphSnapshot>(&s).ok())
        .unwrap_or_default()
}

pub fn save_snapshot(
    path: &Path,
    engine_mode: &str,
    nodes: &BTreeMap<String, GraphNode>,
    edges: &BTreeMap<String, GraphEdge>,
    processed_events: &BTreeSet<String>,
    processed_keys: &BTreeSet<String>,
) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let trim_set = |set: &BTreeSet<String>| -> BTreeSet<String> {
        let skip = set.len().saturating_sub(5000);
        set.iter().skip(skip).cloned().collect()
    };
    let snap = GraphSnapshot {
        updated_at: now_iso_utc(),
        engine_mode: engine_mode.to_string(),
        nodes: nodes.clone(),
        edges: edges.clone(),
        processed_events: trim_set(processed_events),
        processed_keys: trim_set(processed_keys),
    };
    if let Ok(json) = serde_json::to_string(&snap) {
        let tmp = path.with_extension("tmp");
        if fs::write(&tmp, json).is_ok() {
            let _ = fs::rename(tmp, path);
        }
    }
}
