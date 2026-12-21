//! Modules F & G: 5-Layer Verified Learning Memory and 12-Relation Knowledge Graph Engine.

use crate::models::{ClassificationResult, KnowledgeEdge, RelationType};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum KnowledgeStatus {
    Verified,
    UnverifiedAi,
    Rejected,
    Experimental,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeedbackEvent {
    pub id: String,
    pub product_id: String,
    pub original_category: Option<String>,
    pub user_decision: String,
    pub corrected_category: Option<String>,
    pub reason: Option<String>,
    pub model_version: String,
    pub rule_version: String,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerifiedExample {
    pub product_id: String,
    pub product_identity: String,
    pub category_name: String,
    pub status: KnowledgeStatus,
    pub source_feedback_id: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct LearningMemory {
    pub verified_examples: Vec<VerifiedExample>,
    pub feedback_log: Vec<FeedbackEvent>,
    pub rejected_suggestions: Vec<String>,
}

impl LearningMemory {
    pub fn record_feedback(&mut self, event: FeedbackEvent, identity: &str) {
        match event.user_decision.as_str() {
            "APPROVED" => {
                if let Some(cat) = &event.original_category {
                    self.verified_examples.push(VerifiedExample {
                        product_id: event.product_id.clone(),
                        product_identity: identity.to_string(),
                        category_name: cat.clone(),
                        status: KnowledgeStatus::Verified,
                        source_feedback_id: event.id.clone(),
                    });
                }
            }
            "CORRECTED" => {
                if let Some(cat) = &event.corrected_category {
                    self.verified_examples.push(VerifiedExample {
                        product_id: event.product_id.clone(),
                        product_identity: identity.to_string(),
                        category_name: cat.clone(),
                        status: KnowledgeStatus::Verified,
                        source_feedback_id: event.id.clone(),
                    });
                }
            }
            "REJECTED" => {
                self.rejected_suggestions.push(format!(
                    "{}:{}",
                    event.product_id,
                    event.original_category.as_deref().unwrap_or("none")
                ));
            }
            _ => {}
        }
        self.feedback_log.push(event);
    }

    pub fn verified_count(&self) -> usize {
        self.verified_examples
            .iter()
            .filter(|e| e.status == KnowledgeStatus::Verified)
            .count()
    }
}

pub fn build_product_graph_edges(res: &ClassificationResult) -> Vec<KnowledgeEdge> {
    let mut edges = Vec::new();
    edges.push(edge(
        &res.product_id,
        "Product",
        &res.product_identity,
        "TechnicalConcept",
        RelationType::IsA,
        res.confidence.identity,
    ));
    edges.push(edge(
        &res.product_id,
        "Product",
        &res.product_family,
        "ProductFamily",
        RelationType::BelongsTo,
        res.confidence.overall,
    ));
    if let Some(cat) = &res.proposed_category {
        edges.push(edge(
            &res.product_id,
            "Product",
            cat,
            "Category",
            RelationType::BelongsTo,
            res.confidence.category_match,
        ));
    }
    for attr in &res.attributes {
        let rel = match attr.key.as_str() {
            "standard" => RelationType::HasStandard,
            "material" => RelationType::MadeOf,
            _ => RelationType::HasAttribute,
        };
        edges.push(edge(
            &res.product_id,
            "Product",
            &format!("{}:{}", attr.key, attr.value),
            "Attribute",
            rel,
            attr.confidence,
        ));
    }
    if res.product_identity == "Accessory Spring" {
        edges.push(edge(
            &res.product_id,
            "Product",
            "Reformer Machine",
            "ProductFamily",
            RelationType::CompatibleWith,
            0.90,
        ));
    }
    edges
}

fn edge(
    src: &str,
    src_t: &str,
    tgt: &str,
    tgt_t: &str,
    rel: RelationType,
    conf: f64,
) -> KnowledgeEdge {
    KnowledgeEdge {
        source_id: src.to_string(),
        source_type: src_t.to_string(),
        target_id: tgt.to_string(),
        target_type: tgt_t.to_string(),
        relation: rel,
        confidence: conf,
        provenance: "product-intelligence-core".to_string(),
        validation_status: "PENDING_VERIFICATION".to_string(),
        version: 1,
    }
}
