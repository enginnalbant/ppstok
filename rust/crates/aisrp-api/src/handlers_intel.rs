//! Intelligence Axum handlers: resolve, resolve/batch, labels/analyze, search/semantic,
//! feedback, index/delta, and models/status.

use crate::state::{IndexDeltaEntry, SharedAisrpState};
use aisrp_core::{
    analyze_label, FeedbackIngestResult, FeedbackRecord, LabelAnalysis, ModelRegistryEntry,
    ProductResolutionResult, RecognitionEvent, ResolutionCandidate,
};
use axum::{
    extract::{Query, State},
    Json,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct ResolveRequest {
    pub tenant_id: Option<String>,
    pub event: RecognitionEvent,
}

#[derive(Debug, Deserialize)]
pub struct ResolveBatchRequest {
    pub tenant_id: Option<String>,
    pub events: Vec<RecognitionEvent>,
}

#[derive(Debug, Serialize)]
pub struct ResolveBatchResponse {
    pub count: usize,
    pub results: Vec<ProductResolutionResult>,
}

#[derive(Debug, Deserialize)]
pub struct LabelAnalyzeRequest {
    pub raw_text: String,
}

#[derive(Debug, Deserialize)]
pub struct SemanticSearchRequest {
    pub tenant_id: Option<String>,
    pub query: String,
    pub embedding: Option<Vec<f32>>,
    pub limit: Option<usize>,
}

#[derive(Debug, Serialize)]
pub struct SemanticSearchResponse {
    pub query: String,
    pub candidates: Vec<ResolutionCandidate>,
}

#[derive(Debug, Deserialize)]
pub struct IndexDeltaQuery {
    pub since: Option<u64>,
    pub tenant_id: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct IndexDeltaResponse {
    pub current_version: u64,
    pub entries: Vec<IndexDeltaEntry>,
}

#[derive(Debug, Serialize)]
pub struct ModelsStatusResponse {
    pub models: Vec<ModelRegistryEntry>,
    pub feedback_count: usize,
    pub verified_aliases_count: usize,
    pub pending_outbox_jobs: usize,
}

pub async fn post_resolve(
    State(state): State<SharedAisrpState>,
    Json(req): Json<ResolveRequest>,
) -> Json<ProductResolutionResult> {
    let guard = state.read().expect("aisrp state lock");
    let tenant = req.tenant_id.as_deref().unwrap_or("default");
    Json(guard.index.resolve(tenant, &req.event))
}

pub async fn post_resolve_batch(
    State(state): State<SharedAisrpState>,
    Json(req): Json<ResolveBatchRequest>,
) -> Json<ResolveBatchResponse> {
    let guard = state.read().expect("aisrp state lock");
    let tenant = req.tenant_id.as_deref().unwrap_or("default");
    let results: Vec<ProductResolutionResult> = req
        .events
        .iter()
        .map(|ev| guard.index.resolve(tenant, ev))
        .collect();
    Json(ResolveBatchResponse {
        count: results.len(),
        results,
    })
}

pub async fn post_analyze_label(Json(req): Json<LabelAnalyzeRequest>) -> Json<LabelAnalysis> {
    Json(analyze_label(&req.raw_text))
}

pub async fn post_semantic_search(
    State(state): State<SharedAisrpState>,
    Json(req): Json<SemanticSearchRequest>,
) -> Json<SemanticSearchResponse> {
    let guard = state.read().expect("aisrp state lock");
    let tenant = req.tenant_id.as_deref().unwrap_or("default");
    let limit = req.limit.unwrap_or(5);
    let candidates =
        guard
            .index
            .semantic_search(tenant, &req.query, req.embedding.as_deref(), limit);
    Json(SemanticSearchResponse {
        query: req.query,
        candidates,
    })
}

pub async fn post_feedback(
    State(state): State<SharedAisrpState>,
    Json(record): Json<FeedbackRecord>,
) -> Json<FeedbackIngestResult> {
    let mut guard = state.write().expect("aisrp state lock");
    let tenant = record.tenant_id.clone();
    let selected_pid = record.selected_product_id.clone();
    let result = guard.learning.record_feedback(record);
    if let (Some(pid), Some(alias)) = (selected_pid, result.promoted_alias.clone()) {
        if let Some(prod) = guard
            .index
            .products
            .iter_mut()
            .find(|p| p.tenant_id == tenant && p.product_id == pid)
        {
            if !prod.aliases.iter().any(|a| a.eq_ignore_ascii_case(&alias)) {
                prod.aliases.push(alias.clone());
            }
        }
        guard.record_delta(&tenant, "product_alias", &pid, "ALIAS_PROMOTED", alias);
    }
    Json(result)
}

pub async fn get_index_delta(
    State(state): State<SharedAisrpState>,
    Query(q): Query<IndexDeltaQuery>,
) -> Json<IndexDeltaResponse> {
    let guard = state.read().expect("aisrp state lock");
    let since = q.since.unwrap_or(0);
    let tenant = q.tenant_id.as_deref().unwrap_or("default");
    let entries = guard
        .delta_log
        .iter()
        .filter(|e| e.version > since && e.tenant_id == tenant)
        .cloned()
        .collect();
    Json(IndexDeltaResponse {
        current_version: guard.index_version,
        entries,
    })
}

pub async fn get_models_status(
    State(state): State<SharedAisrpState>,
) -> Json<ModelsStatusResponse> {
    let guard = state.read().expect("aisrp state lock");
    let pending_outbox = guard
        .outbox
        .jobs
        .iter()
        .filter(|j| j.status == "pending" || j.status == "failed")
        .count();
    Json(ModelsStatusResponse {
        models: guard.learning.models.clone(),
        feedback_count: guard.learning.feedback.len(),
        verified_aliases_count: guard.learning.verified_aliases.len(),
        pending_outbox_jobs: pending_outbox,
    })
}
