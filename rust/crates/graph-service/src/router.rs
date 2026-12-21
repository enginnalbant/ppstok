//! Axum HTTP router for single-writer Knowledge Graph API.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::{Arc, RwLock};

use crate::store::GraphStore;

pub type SharedGraphStore = Arc<RwLock<GraphStore>>;

#[derive(Debug, Deserialize)]
pub struct GraphBatchPayload {
    pub event_id: Option<String>,
    pub idempotency_key: Option<String>,
    #[serde(default)]
    pub nodes: Vec<Value>,
    #[serde(default)]
    pub edges: Vec<Value>,
}

async fn health_graph(State(store): State<SharedGraphStore>) -> impl IntoResponse {
    let guard = store.read().expect("graph lock");
    let mut stats = guard.stats();
    if let Some(obj) = stats.as_object_mut() {
        obj.insert("ok".into(), json!(true));
    }
    Json(stats)
}

async fn graph_stats(State(store): State<SharedGraphStore>) -> impl IntoResponse {
    Json(store.read().expect("graph lock").stats())
}

async fn graph_verify(State(store): State<SharedGraphStore>) -> impl IntoResponse {
    Json(store.read().expect("graph lock").verify_integrity())
}

async fn graph_upsert(
    State(store): State<SharedGraphStore>,
    Json(body): Json<GraphBatchPayload>,
) -> impl IntoResponse {
    let mut guard = store.write().expect("graph lock");
    match guard.upsert_batch(
        &body.nodes,
        &body.edges,
        body.event_id.as_deref(),
        body.idempotency_key.as_deref(),
    ) {
        Ok(res) => (StatusCode::OK, Json(res)),
        Err(err) => (StatusCode::BAD_REQUEST, Json(json!({ "detail": err }))),
    }
}

async fn graph_rebuild(
    State(store): State<SharedGraphStore>,
    Json(body): Json<GraphBatchPayload>,
) -> impl IntoResponse {
    let mut guard = store.write().expect("graph lock");
    match guard.rebuild_and_verify(&body.nodes, &body.edges) {
        Ok(res) => (StatusCode::OK, Json(res)),
        Err(err) => (StatusCode::BAD_REQUEST, Json(json!({ "detail": err }))),
    }
}

async fn graph_neighbors(
    State(store): State<SharedGraphStore>,
    Path(node_id): Path<String>,
) -> impl IntoResponse {
    let res = store.read().expect("graph lock").get_neighbors(&node_id);
    if res.get("found").and_then(Value::as_bool) == Some(true) {
        (StatusCode::OK, Json(res))
    } else {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "detail": format!("Node not found: {node_id}") })),
        )
    }
}

async fn graph_product_impact(
    State(store): State<SharedGraphStore>,
    Path(product_id): Path<String>,
) -> impl IntoResponse {
    let res = store
        .read()
        .expect("graph lock")
        .get_product_impact(&product_id);
    if res.get("found").and_then(Value::as_bool) == Some(true) {
        (StatusCode::OK, Json(res))
    } else {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "detail": format!("Product node not found: {product_id}") })),
        )
    }
}

pub fn build_router(shared: SharedGraphStore) -> Router {
    Router::new()
        .route("/api/health/graph", get(health_graph))
        .route("/api/graph/health", get(health_graph))
        .route("/api/graph/stats", get(graph_stats))
        .route("/api/graph/verify", get(graph_verify))
        .route("/api/graph/upsert", post(graph_upsert))
        .route("/api/graph/rebuild", post(graph_rebuild))
        .route("/api/graph/neighbors/:node_id", get(graph_neighbors))
        .route(
            "/api/graph/impact/product/:product_id",
            get(graph_product_impact),
        )
        .with_state(shared)
}
