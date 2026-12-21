//! Shared state, RBAC policy, idempotent batch job store, and Ollama Tier-5 fallback adapter.

use product_intelligence_core::{
    default_taxonomy, discovery::CategoryVersionSnapshot, CategoryNode, ClassificationResult,
    EvaluationReport, FeedbackEvent, LearningMemory, PolicyConfig, ProductAnalysis,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchJobRecord {
    pub job_id: String,
    pub idempotency_key: String,
    pub status: String,
    pub total_items: usize,
    pub processed_items: usize,
    pub results: Vec<ClassificationResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditEventRecord {
    pub id: String,
    pub action: String,
    pub actor_role: String,
    pub target_id: String,
    pub detail: String,
    pub timestamp: String,
}

#[derive(Debug, Clone)]
pub struct EngineState {
    pub categories: Vec<CategoryNode>,
    pub category_snapshots: Vec<CategoryVersionSnapshot>,
    pub analyses: HashMap<String, ProductAnalysis>,
    pub recommendations: HashMap<String, ClassificationResult>,
    pub batch_jobs: HashMap<String, BatchJobRecord>,
    pub learning: LearningMemory,
    pub policy: PolicyConfig,
    pub last_evaluation: Option<EvaluationReport>,
    pub audit_log: Vec<AuditEventRecord>,
    pub ollama_base_url: Option<String>,
    pub ollama_model: String,
}

pub type SharedEngineState = Arc<RwLock<EngineState>>;

impl EngineState {
    pub fn bootstrap() -> Self {
        let initial_categories = default_taxonomy();
        let initial_snap = CategoryVersionSnapshot {
            version: 1,
            timestamp: "2026-12-11T00:00:00Z".into(),
            reason: "Initial verified taxonomy baseline".into(),
            categories: initial_categories.clone(),
        };
        Self {
            categories: initial_categories,
            category_snapshots: vec![initial_snap],
            analyses: HashMap::new(),
            recommendations: HashMap::new(),
            batch_jobs: HashMap::new(),
            learning: LearningMemory::default(),
            policy: PolicyConfig::default(),
            last_evaluation: None,
            audit_log: vec![AuditEventRecord {
                id: "aud-0001".into(),
                action: "ENGINE_BOOTSTRAPPED".into(),
                actor_role: "SYSTEM".into(),
                target_id: "taxonomy-v1".into(),
                detail: "Loaded verified baseline taxonomy and policy v1.0.0".into(),
                timestamp: "2026-12-11T00:00:00Z".into(),
            }],
            ollama_base_url: std::env::var("OLLAMA_BASE_URL").ok(),
            ollama_model: std::env::var("OLLAMA_MODEL").unwrap_or_else(|_| "qwen3.5:4b".into()),
        }
    }

    pub fn append_audit(
        &mut self,
        action: &str,
        actor_role: &str,
        target_id: &str,
        detail: String,
    ) {
        let next_id = format!("aud-{:04}", self.audit_log.len() + 1);
        self.audit_log.push(AuditEventRecord {
            id: next_id,
            action: action.into(),
            actor_role: actor_role.into(),
            target_id: target_id.into(),
            detail,
            timestamp: "2026-12-11T12:00:00Z".into(),
        });
    }

    pub fn record_feedback(&mut self, event: FeedbackEvent, identity: &str, actor_role: &str) {
        self.append_audit(
            "FEEDBACK_RECORDED",
            actor_role,
            &event.product_id,
            format!(
                "Decision={} corrected={:?}",
                event.user_decision, event.corrected_category
            ),
        );
        self.learning.record_feedback(event, identity);
    }
}
