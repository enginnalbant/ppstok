//! Thin Axum router wiring for Rust AI Platform API.

use axum::{
    extract::State,
    response::IntoResponse,
    routing::{delete, get, post},
    Json, Router,
};
use serde_json::json;

use crate::routes_gw_rag::{
    gw_approvals, gw_audit, gw_authorize, gw_decide, rag_ingest, rag_list, rag_search, rag_verify,
};
use crate::routes_ops::{
    eval_run, eval_state, learning_feedback, learning_snap, memory_delete, report_excel,
    report_kpi, report_pdf,
};
use crate::SharedAiState;

async fn health_ai(State(state): State<SharedAiState>) -> impl IntoResponse {
    let g = state.read().expect("ai lock");
    Json(
        json!({ "service": "ai-platform-api-rs", "ok": true, "gatewayPersistence": g.gateway.backend_name() }),
    )
}

pub fn build_router(shared: SharedAiState) -> Router {
    Router::new()
        .route("/api/health/ai", get(health_ai))
        .route("/api/ai/gateway/authorize", post(gw_authorize))
        .route("/api/ai/gateway/approvals", get(gw_approvals))
        .route("/api/ai/gateway/approvals/:id/decide", post(gw_decide))
        .route("/api/ai/gateway/audit", get(gw_audit))
        .route("/api/ai/documents/ingest", post(rag_ingest))
        .route("/api/ai/documents", get(rag_list))
        .route("/api/ai/documents/:id/verify", post(rag_verify))
        .route("/api/ai/documents/search", get(rag_search))
        .route("/api/reports/kpi-snapshot", post(report_kpi))
        .route("/api/reports/pdf", post(report_pdf))
        .route("/api/reports/excel", post(report_excel))
        .route("/api/ai/learning", get(learning_snap))
        .route("/api/ai/feedback", post(learning_feedback))
        .route("/api/ai/memory/:id", delete(memory_delete))
        .route("/api/ai/evaluation", get(eval_state))
        .route("/api/ai/evaluation/run/:id", post(eval_run))
        .with_state(shared)
}
