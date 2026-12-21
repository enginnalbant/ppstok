//! Product analysis, classification, and idempotent batch Axum handlers.

use crate::handlers_gov::extract_role;
use crate::state::{BatchJobRecord, SharedEngineState};
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    Json,
};
use product_intelligence_core::{
    analyze_product, classify_product, ClassificationResult, ProductAnalysis, ProductInput,
};
use serde::Deserialize;

#[derive(Debug, Deserialize)]
pub struct BatchClassifyRequest {
    pub idempotency_key: String,
    pub products: Vec<ProductInput>,
}

pub async fn post_analyze_product(
    State(state): State<SharedEngineState>,
    Json(input): Json<ProductInput>,
) -> Json<ProductAnalysis> {
    let analysis = analyze_product(&input);
    if let Ok(mut guard) = state.write() {
        guard
            .analyses
            .insert(input.product_id.clone(), analysis.clone());
    }
    Json(analysis)
}

pub async fn post_classify_product(
    State(state): State<SharedEngineState>,
    Json(input): Json<ProductInput>,
) -> Json<ClassificationResult> {
    let mut guard = state.write().expect("engine state lock");
    let analysis = analyze_product(&input);
    let result = classify_product(&input, &guard.categories, &guard.policy);
    guard.analyses.insert(input.product_id.clone(), analysis);
    guard
        .recommendations
        .insert(input.product_id.clone(), result.clone());
    Json(result)
}

pub async fn post_classify_batch(
    State(state): State<SharedEngineState>,
    headers: HeaderMap,
    Json(req): Json<BatchClassifyRequest>,
) -> Json<BatchJobRecord> {
    let mut guard = state.write().expect("engine state lock");
    if let Some(existing) = guard
        .batch_jobs
        .values()
        .find(|j| j.idempotency_key == req.idempotency_key)
    {
        return Json(existing.clone());
    }
    let job_id = format!("job-{:04}", guard.batch_jobs.len() + 1);
    let results: Vec<ClassificationResult> = req
        .products
        .iter()
        .map(|p| classify_product(p, &guard.categories, &guard.policy))
        .collect();
    for res in &results {
        guard
            .recommendations
            .insert(res.product_id.clone(), res.clone());
    }
    let job = BatchJobRecord {
        job_id: job_id.clone(),
        idempotency_key: req.idempotency_key,
        status: "COMPLETED".into(),
        total_items: results.len(),
        processed_items: results.len(),
        results,
    };
    guard.append_audit(
        "BATCH_CLASSIFIED",
        &extract_role(&headers),
        &job_id,
        format!("Processed {} items", job.total_items),
    );
    guard.batch_jobs.insert(job_id, job.clone());
    Json(job)
}

pub async fn get_product_analysis(
    State(state): State<SharedEngineState>,
    Path(id): Path<String>,
) -> Result<Json<ProductAnalysis>, StatusCode> {
    let guard = state.read().expect("engine state lock");
    guard
        .analyses
        .get(&id)
        .cloned()
        .map(Json)
        .ok_or(StatusCode::NOT_FOUND)
}

pub async fn get_product_recommendations(
    State(state): State<SharedEngineState>,
    Path(id): Path<String>,
) -> Result<Json<ClassificationResult>, StatusCode> {
    let guard = state.read().expect("engine state lock");
    guard
        .recommendations
        .get(&id)
        .cloned()
        .map(Json)
        .ok_or(StatusCode::NOT_FOUND)
}
