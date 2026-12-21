//! Library exports & Axum health/ingest router for Rust event-worker.

pub mod envelope;
pub mod envelope_types;
pub mod event_router;
pub mod event_router_domain;
pub mod relay;
pub mod retry_policy;
pub mod stock_transition;

use axum::{
    extract::State,
    http::StatusCode,
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use serde_json::{json, Value};
use std::sync::{Arc, RwLock};

use crate::envelope::SUPPORTED_EVENT_TYPES;
use crate::relay::InMemoryOutboxRelay;

pub type SharedRelay = Arc<RwLock<InMemoryOutboxRelay>>;

async fn health(State(relay): State<SharedRelay>) -> impl IntoResponse {
    let g = relay.read().expect("relay lock");
    Json(json!({
        "ok": true,
        "service": "event-worker-rs",
        "supportedEvents": SUPPORTED_EVENT_TYPES.len(),
        "queueLen": g.queue.len(),
        "dlqLen": g.dlq.len(),
        "checkpoint": g.checkpoint,
    }))
}

async fn ingest(
    State(relay): State<SharedRelay>,
    Json(docs): Json<Vec<Value>>,
) -> impl IntoResponse {
    let mut g = relay.write().expect("relay lock");
    (StatusCode::OK, Json(g.ingest_batch(&docs)))
}

async fn dlq(State(relay): State<SharedRelay>) -> impl IntoResponse {
    Json(json!({ "deadLetters": relay.read().expect("relay lock").dlq }))
}

pub fn build_router(shared: SharedRelay) -> Router {
    Router::new()
        .route("/api/health/worker", get(health))
        .route("/api/worker/relay", post(ingest))
        .route("/api/worker/dlq", get(dlq))
        .with_state(shared)
}
