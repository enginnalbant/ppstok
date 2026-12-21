//! Graph neighborhood & product impact query helpers.

use serde_json::{json, Value};
use std::collections::BTreeSet;

use crate::snapshot::{GraphEdge, GraphNode};
use crate::store::GraphStore;

impl GraphStore {
    pub fn get_neighbors(&self, node_id: &str) -> Value {
        let Some(center) = self.nodes.get(node_id) else {
            return json!({ "found": false, "node": null, "neighbors": [], "edges": [] });
        };
        let rel_edges: Vec<&GraphEdge> = self
            .edges
            .values()
            .filter(|e| e.source == node_id || e.target == node_id)
            .collect();
        let neighbor_ids: BTreeSet<&str> = rel_edges
            .iter()
            .map(|e| {
                if e.source == node_id {
                    e.target.as_str()
                } else {
                    e.source.as_str()
                }
            })
            .collect();
        let neighbors: Vec<&GraphNode> = neighbor_ids
            .into_iter()
            .filter_map(|nid| self.nodes.get(nid))
            .collect();
        json!({ "found": true, "node": center, "neighbors": neighbors, "edges": rel_edges })
    }

    pub fn get_product_impact(&self, product_id: &str) -> Value {
        let key = if self.nodes.contains_key(product_id) {
            product_id.to_string()
        } else {
            format!("PRODUCT-{product_id}")
        };
        let hop1 = self.get_neighbors(&key);
        if hop1.get("found").and_then(Value::as_bool) != Some(true) {
            return json!({
                "found": false, "product_id": key,
                "suppliers": [], "orders": [], "subcontractors": [], "warehouses": [],
            });
        }
        let neighbors = hop1
            .get("neighbors")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        let filter = |labels: &[&str]| -> Vec<Value> {
            neighbors
                .iter()
                .filter(|n| {
                    n.get("label")
                        .and_then(Value::as_str)
                        .is_some_and(|l| labels.contains(&l))
                })
                .cloned()
                .collect()
        };
        let edge_count = hop1
            .get("edges")
            .and_then(Value::as_array)
            .map_or(0, Vec::len);
        json!({
            "found": true,
            "product": hop1.get("node").cloned().unwrap_or(Value::Null),
            "suppliers": filter(&["Supplier"]),
            "orders": filter(&["PurchaseOrder", "PurchaseRequest", "SupplierQuote"]),
            "subcontractors": filter(&["Subcontractor", "SubcontractOrder"]),
            "warehouses": filter(&["Warehouse"]),
            "edge_count": edge_count,
        })
    }
}
