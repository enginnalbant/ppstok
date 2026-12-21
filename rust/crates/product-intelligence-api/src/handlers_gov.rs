//! Governance, category proposal/rollback, feedback, and evaluation Axum handlers.

use crate::state::SharedEngineState;
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    Json,
};
use product_intelligence_core::{
    detect_duplicate_categories, rollback_categories, run_evaluation_benchmark,
    CategoryLifecycleState, CategoryNode, EvaluationReport, FeedbackEvent,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct CategoryProposalRequest {
    pub name: String,
    pub parent_id: Option<String>,
    pub expected_family: String,
    pub expected_identities: Vec<String>,
    pub description: String,
}

#[derive(Debug, Deserialize)]
pub struct RollbackRequest {
    pub target_version: u32,
}

#[derive(Debug, Serialize)]
pub struct LearningStatusResponse {
    pub verified_examples: usize,
    pub feedback_events: usize,
    pub rejected_suggestions: usize,
    pub ollama_configured: bool,
    pub ollama_model: String,
}

pub fn extract_role(headers: &HeaderMap) -> String {
    headers
        .get("x-aurolis-role")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("CATALOG_REVIEWER")
        .to_uppercase()
}

pub async fn get_category_candidates(
    State(state): State<SharedEngineState>,
) -> Json<serde_json::Value> {
    let guard = state.read().expect("engine state lock");
    let duplicates = detect_duplicate_categories(&guard.categories);
    Json(serde_json::json!({ "categories": guard.categories, "duplicate_alerts": duplicates }))
}

pub async fn post_category_proposal(
    State(state): State<SharedEngineState>,
    headers: HeaderMap,
    Json(req): Json<CategoryProposalRequest>,
) -> Json<CategoryNode> {
    let mut guard = state.write().expect("engine state lock");
    let next_ver = guard.category_snapshots.len() as u32 + 1;
    let node = CategoryNode {
        id: format!("cat-prop-{}", next_ver),
        name: req.name.clone(),
        parent_id: req.parent_id,
        path: vec![req.expected_family.clone(), req.name],
        description: req.description,
        lifecycle_state: CategoryLifecycleState::Proposed,
        expected_identities: req.expected_identities,
        expected_family: req.expected_family,
        version: next_ver,
    };
    guard.categories.push(node.clone());
    guard.append_audit(
        "CATEGORY_PROPOSED",
        &extract_role(&headers),
        &node.id,
        format!("Proposed {}", node.name),
    );
    Json(node)
}

pub async fn post_approve_category_change(
    State(state): State<SharedEngineState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<CategoryNode>, StatusCode> {
    let role = extract_role(&headers);
    if role != "ADMIN" && role != "TAXONOMY_GOVERNOR" {
        return Err(StatusCode::FORBIDDEN);
    }
    let mut guard = state.write().expect("engine state lock");
    let idx = guard
        .categories
        .iter()
        .position(|c| c.id == id)
        .ok_or(StatusCode::NOT_FOUND)?;
    guard.categories[idx].lifecycle_state = CategoryLifecycleState::Active;
    let updated = guard.categories[idx].clone();
    let ver = guard.category_snapshots.len() as u32 + 1;
    let snap_cats = guard.categories.clone();
    guard.category_snapshots.push(
        product_intelligence_core::discovery::CategoryVersionSnapshot {
            version: ver,
            timestamp: "2026-12-11T12:05:00Z".into(),
            reason: format!("Approved category {}", updated.name),
            categories: snap_cats,
        },
    );
    guard.append_audit(
        "CATEGORY_APPROVED",
        &role,
        &id,
        format!("Activated {} as v{}", updated.name, ver),
    );
    Ok(Json(updated))
}

pub async fn post_rollback_category(
    State(state): State<SharedEngineState>,
    headers: HeaderMap,
    Path(id): Path<String>,
    Json(req): Json<RollbackRequest>,
) -> Result<Json<Vec<CategoryNode>>, StatusCode> {
    let role = extract_role(&headers);
    if role != "ADMIN" && role != "TAXONOMY_GOVERNOR" {
        return Err(StatusCode::FORBIDDEN);
    }
    let mut guard = state.write().expect("engine state lock");
    let restored = rollback_categories(&guard.category_snapshots, req.target_version)
        .ok_or(StatusCode::NOT_FOUND)?;
    guard.categories = restored.clone();
    guard.append_audit(
        "CATEGORY_ROLLBACK",
        &role,
        &id,
        format!("Rolled back taxonomy to v{}", req.target_version),
    );
    Ok(Json(restored))
}

pub async fn post_feedback(
    State(state): State<SharedEngineState>,
    headers: HeaderMap,
    Json(event): Json<FeedbackEvent>,
) -> Json<LearningStatusResponse> {
    let mut guard = state.write().expect("engine state lock");
    let identity = guard
        .analyses
        .get(&event.product_id)
        .map(|a| a.product_identity.clone())
        .unwrap_or_else(|| "Unknown Product".into());
    guard.record_feedback(event, &identity, &extract_role(&headers));
    Json(LearningStatusResponse {
        verified_examples: guard.learning.verified_count(),
        feedback_events: guard.learning.feedback_log.len(),
        rejected_suggestions: guard.learning.rejected_suggestions.len(),
        ollama_configured: guard.ollama_base_url.is_some(),
        ollama_model: guard.ollama_model.clone(),
    })
}

pub async fn get_learning_status(
    State(state): State<SharedEngineState>,
) -> Json<LearningStatusResponse> {
    let guard = state.read().expect("engine state lock");
    Json(LearningStatusResponse {
        verified_examples: guard.learning.verified_count(),
        feedback_events: guard.learning.feedback_log.len(),
        rejected_suggestions: guard.learning.rejected_suggestions.len(),
        ollama_configured: guard.ollama_base_url.is_some(),
        ollama_model: guard.ollama_model.clone(),
    })
}

pub async fn get_evaluation_metrics(
    State(state): State<SharedEngineState>,
) -> Json<EvaluationReport> {
    let guard = state.read().expect("engine state lock");
    let report = guard
        .last_evaluation
        .clone()
        .unwrap_or_else(|| run_evaluation_benchmark(&guard.policy));
    Json(report)
}

pub async fn post_evaluation_run(State(state): State<SharedEngineState>) -> Json<EvaluationReport> {
    let mut guard = state.write().expect("engine state lock");
    let report = run_evaluation_benchmark(&guard.policy);
    guard.last_evaluation = Some(report.clone());
    guard.append_audit(
        "EVALUATION_RUN",
        "SYSTEM",
        "benchmark-a-g",
        format!("Identity accuracy={}", report.identity_accuracy),
    );
    Json(report)
}
