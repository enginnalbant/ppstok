//! Aurolis Product Intelligence Engine — Axum HTTP Server entry point.

mod handlers;
mod handlers_gov;
mod state;

use axum::{
    routing::{get, post},
    Router,
};
use state::{EngineState, SharedEngineState};
use std::sync::{Arc, RwLock};

pub fn build_router(shared: SharedEngineState) -> Router {
    Router::new()
        .route(
            "/api/v1/intelligence/analyze-product",
            post(handlers::post_analyze_product),
        )
        .route(
            "/api/v1/intelligence/classify-product",
            post(handlers::post_classify_product),
        )
        .route(
            "/api/v1/intelligence/classify-batch",
            post(handlers::post_classify_batch),
        )
        .route(
            "/api/v1/intelligence/products/:id/analysis",
            get(handlers::get_product_analysis),
        )
        .route(
            "/api/v1/intelligence/products/:id/recommendations",
            get(handlers::get_product_recommendations),
        )
        .route(
            "/api/v1/intelligence/categories/candidates",
            get(handlers_gov::get_category_candidates),
        )
        .route(
            "/api/v1/intelligence/categories/proposals",
            post(handlers_gov::post_category_proposal),
        )
        .route(
            "/api/v1/intelligence/categories/:id/approve-change",
            post(handlers_gov::post_approve_category_change),
        )
        .route(
            "/api/v1/intelligence/categories/:id/rollback",
            post(handlers_gov::post_rollback_category),
        )
        .route(
            "/api/v1/intelligence/feedback",
            post(handlers_gov::post_feedback),
        )
        .route(
            "/api/v1/intelligence/learning/status",
            get(handlers_gov::get_learning_status),
        )
        .route(
            "/api/v1/intelligence/evaluation/metrics",
            get(handlers_gov::get_evaluation_metrics),
        )
        .route(
            "/api/v1/intelligence/evaluation/run",
            post(handlers_gov::post_evaluation_run),
        )
        .with_state(shared)
}

#[tokio::main]
async fn main() {
    let shared = Arc::new(RwLock::new(EngineState::bootstrap()));
    let app = build_router(shared);
    let addr = std::env::var("PI_API_BIND").unwrap_or_else(|_| "0.0.0.0:8088".into());
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .expect("bind PI API listener");
    axum::serve(listener, app)
        .await
        .expect("serve Product Intelligence API");
}
