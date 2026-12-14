//! Tenant-scoped product knowledge graph with provenance, verification status,
//! bounded BFS traversal, and strict prohibition against auto-promoting SIMILAR_TO -> SUBSTITUTE_FOR.

use crate::models::{KnowledgeEdge, KnowledgeNode, VerificationStatus};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet, VecDeque};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphTraversalHit {
    pub node: KnowledgeNode,
    pub relation_type: String,
    pub depth: usize,
    pub path: Vec<String>,
    pub confidence: f64,
}

#[derive(Debug, Clone, Default)]
pub struct KnowledgeGraphStore {
    pub nodes: BTreeMap<String, KnowledgeNode>,
    pub edges: Vec<KnowledgeEdge>,
}

impl KnowledgeGraphStore {
    pub fn upsert_node(&mut self, node: KnowledgeNode) {
        self.nodes.insert(node.id.clone(), node);
    }

    pub fn add_edge(&mut self, edge: KnowledgeEdge) -> Result<(), String> {
        if edge.source.trim().is_empty() {
            return Err("Graph edge requires non-empty provenance source".into());
        }
        if !(0.0..=1.0).contains(&edge.confidence) {
            return Err("Graph edge confidence must be between 0.0 and 1.0".into());
        }
        let from_ok = self
            .nodes
            .get(&edge.from_node_id)
            .is_some_and(|n| n.tenant_id == edge.tenant_id);
        let to_ok = self
            .nodes
            .get(&edge.to_node_id)
            .is_some_and(|n| n.tenant_id == edge.tenant_id);
        if !from_ok || !to_ok {
            return Err("Both endpoint nodes must exist within the same tenant".into());
        }
        if edge.relation_type == "SUBSTITUTE_FOR" {
            let auto_src =
                edge.source.starts_with("ai_auto") || edge.source.starts_with("similarity_auto");
            if auto_src || edge.verification_status != VerificationStatus::Verified {
                return Err("SUBSTITUTE_FOR cannot be auto-promoted from SIMILAR_TO; requires verified human provenance".into());
            }
        }
        self.edges.push(edge);
        Ok(())
    }

    pub fn promote_similarity_to_substitute(
        &mut self,
        tenant_id: &str,
        from_node_id: &str,
        to_node_id: &str,
        reviewer_id: Option<&str>,
    ) -> Result<KnowledgeEdge, String> {
        let reviewer = reviewer_id
            .map(str::trim)
            .filter(|r| !r.is_empty())
            .ok_or_else(|| "Automatic promotion of SIMILAR_TO to SUBSTITUTE_FOR is forbidden; reviewer_id required".to_string())?;
        let has_sim = self.edges.iter().any(|e| {
            e.tenant_id == tenant_id
                && e.from_node_id == from_node_id
                && e.to_node_id == to_node_id
                && e.relation_type == "SIMILAR_TO"
        });
        if !has_sim {
            return Err("No existing SIMILAR_TO edge found to promote".into());
        }
        let edge = KnowledgeEdge {
            id: format!("edge-sub-{}-{}", from_node_id, to_node_id),
            tenant_id: tenant_id.into(),
            from_node_id: from_node_id.into(),
            relation_type: "SUBSTITUTE_FOR".into(),
            to_node_id: to_node_id.into(),
            source: format!("human_verified:{}", reviewer),
            confidence: 1.0,
            verification_status: VerificationStatus::Verified,
        };
        self.add_edge(edge.clone())?;
        Ok(edge)
    }

    pub fn outgoing_edges(&self, tenant_id: &str, node_id: &str) -> Vec<&KnowledgeEdge> {
        self.edges
            .iter()
            .filter(|e| e.tenant_id == tenant_id && e.from_node_id == node_id)
            .collect()
    }

    pub fn incoming_edges(&self, tenant_id: &str, node_id: &str) -> Vec<&KnowledgeEdge> {
        self.edges
            .iter()
            .filter(|e| e.tenant_id == tenant_id && e.to_node_id == node_id)
            .collect()
    }

    pub fn traverse_bfs(
        &self,
        tenant_id: &str,
        start_node_id: &str,
        max_depth: usize,
        relation_filter: Option<&[&str]>,
        verified_only: bool,
    ) -> Vec<GraphTraversalHit> {
        let Some(root) = self.nodes.get(start_node_id) else {
            return Vec::new();
        };
        if root.tenant_id != tenant_id {
            return Vec::new();
        }
        let mut visited = HashSet::from([start_node_id.to_string()]);
        let mut queue: VecDeque<(String, usize, Vec<String>, f64)> = VecDeque::from([(
            start_node_id.to_string(),
            0,
            vec![start_node_id.to_string()],
            1.0,
        )]);
        let mut hits = Vec::new();

        while let Some((curr_id, depth, path, conf)) = queue.pop_front() {
            if depth >= max_depth {
                continue;
            }
            for edge in self.outgoing_edges(tenant_id, &curr_id) {
                if verified_only && edge.verification_status != VerificationStatus::Verified {
                    continue;
                }
                if let Some(allowed) = relation_filter {
                    if !allowed.iter().any(|r| *r == edge.relation_type) {
                        continue;
                    }
                }
                if visited.contains(&edge.to_node_id) {
                    continue;
                }
                if let Some(target) = self.nodes.get(&edge.to_node_id) {
                    if target.tenant_id != tenant_id {
                        continue;
                    }
                    visited.insert(target.id.clone());
                    let mut next_path = path.clone();
                    next_path.push(target.id.clone());
                    let next_conf = conf.min(edge.confidence);
                    hits.push(GraphTraversalHit {
                        node: target.clone(),
                        relation_type: edge.relation_type.clone(),
                        depth: depth + 1,
                        path: next_path.clone(),
                        confidence: next_conf,
                    });
                    queue.push_back((target.id.clone(), depth + 1, next_path, next_conf));
                }
            }
        }
        hits
    }
}
