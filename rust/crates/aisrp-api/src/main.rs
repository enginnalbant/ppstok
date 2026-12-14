//! AISRP Axum HTTP API Server exposing all 12 versioned `/api/v1/aisrp/*` endpoints.

mod handlers_intel;
mod handlers_session;
mod state;

#[cfg(test)]
mod tests;

use axum::{
    routing::{get, post},
    Router,
};
use state::{AisrpState, SharedAisrpState};
use std::sync::{Arc, RwLock};

pub fn build_router(shared: SharedAisrpState) -> Router {
    Router::new()
        .route(
            "/api/v1/aisrp/sessions",
            post(handlers_session::post_create_session),
        )
        .route(
            "/api/v1/aisrp/sessions/:id",
            get(handlers_session::get_session),
        )
        .route("/api/v1/aisrp/resolve", post(handlers_intel::post_resolve))
        .route(
            "/api/v1/aisrp/resolve/batch",
            post(handlers_intel::post_resolve_batch),
        )
        .route(
            "/api/v1/aisrp/sessions/:id/events",
            post(handlers_session::post_session_event),
        )
        .route(
            "/api/v1/aisrp/sessions/:id/items",
            post(handlers_session::post_session_item),
        )
        .route(
            "/api/v1/aisrp/sessions/:id/complete",
            post(handlers_session::post_complete_session),
        )
        .route(
            "/api/v1/aisrp/labels/analyze",
            post(handlers_intel::post_analyze_label),
        )
        .route(
            "/api/v1/aisrp/search/semantic",
            post(handlers_intel::post_semantic_search),
        )
        .route(
            "/api/v1/aisrp/feedback",
            post(handlers_intel::post_feedback),
        )
        .route(
            "/api/v1/aisrp/index/delta",
            get(handlers_intel::get_index_delta),
        )
        .route(
            "/api/v1/aisrp/models/status",
            get(handlers_intel::get_models_status),
        )
        .with_state(shared)
}

#[tokio::main]
async fn main() {
    let shared = Arc::new(RwLock::new(AisrpState::bootstrap()));
    let app = build_router(shared);
    let addr = std::env::var("AISRP_API_BIND").unwrap_or_else(|_| "0.0.0.0:8089".into());
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .expect("bind AISRP listener");
    axum::serve(listener, app).await.expect("serve AISRP API");
}
