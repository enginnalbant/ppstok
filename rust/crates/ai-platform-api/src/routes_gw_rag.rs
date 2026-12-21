//! Axum routes for Action Gateway and canonical RAG endpoints.

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::auth::authenticate_headers;
use crate::rag_store::IngestInput;
use crate::SharedAiState;

pub fn err_resp(e: (StatusCode, Value)) -> (StatusCode, Json<Value>) {
    (e.0, Json(e.1))
}

#[derive(Deserialize)]
pub struct SearchParams {
    pub query: String,
    #[serde(default = "default_top_k")]
    pub top_k: usize,
    #[serde(default)]
    pub verified_only: bool,
}

fn default_top_k() -> usize {
    5
}

pub async fn gw_authorize(
    State(s): State<SharedAiState>,
    h: HeaderMap,
    Json(b): Json<Value>,
) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    let p = match authenticate_headers(&h, &secret) {
        Ok(p) => p,
        Err(e) => return err_resp(e),
    };
    let tool = b["tool_name"].as_str().unwrap_or("");
    let sid = b["session_id"].as_str().unwrap_or("gateway");
    let params = b.get("parameters").cloned().unwrap_or_else(|| json!({}));
    let res = s.write().expect("ai lock").gateway.authorize_and_execute(
        &p.uid,
        &p.role,
        &p.scope_id,
        sid,
        tool,
        &params,
    );
    (StatusCode::OK, Json(res))
}

pub async fn gw_approvals(State(s): State<SharedAiState>, h: HeaderMap) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    let p = match authenticate_headers(&h, &secret) {
        Ok(p) => p,
        Err(e) => return err_resp(e),
    };
    let list = s
        .read()
        .expect("ai lock")
        .gateway
        .list_approvals(&p.scope_id);
    (StatusCode::OK, Json(json!({ "approvals": list })))
}

pub async fn gw_decide(
    State(s): State<SharedAiState>,
    h: HeaderMap,
    Path(id): Path<String>,
    Json(b): Json<Value>,
) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    let p = match authenticate_headers(&h, &secret) {
        Ok(p) => p,
        Err(e) => return err_resp(e),
    };
    if let Err(e) = p.require_permission("ai.action.approve") {
        return err_resp(e);
    }
    let dec = b["decision"].as_str().unwrap_or("");
    if dec != "APPROVED" && dec != "REJECTED" {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "Decision must be APPROVED or REJECTED" })),
        );
    }
    match s.write().expect("ai lock").gateway.decide_approval(
        &id,
        dec,
        &p.uid,
        &p.role,
        &p.scope_id,
        b["decision_note"].as_str(),
    ) {
        Ok(rec) => (StatusCode::OK, Json(json!({ "approval": rec }))),
        Err((404, msg)) => (StatusCode::NOT_FOUND, Json(json!({ "detail": msg }))),
        Err((_, msg)) => (StatusCode::FORBIDDEN, Json(json!({ "detail": msg }))),
    }
}

pub async fn gw_audit(State(s): State<SharedAiState>, h: HeaderMap) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    let p = match authenticate_headers(&h, &secret) {
        Ok(p) => p,
        Err(e) => return err_resp(e),
    };
    let logs = s
        .read()
        .expect("ai lock")
        .gateway
        .list_audit_logs(&p.scope_id, 100);
    (StatusCode::OK, Json(json!({ "auditLogs": logs })))
}

pub async fn rag_ingest(
    State(s): State<SharedAiState>,
    h: HeaderMap,
    Json(b): Json<Value>,
) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    let p = match authenticate_headers(&h, &secret) {
        Ok(p) => p,
        Err(e) => return err_resp(e),
    };
    if let Err(e) = p.require_permission("ai.document.read") {
        return err_resp(e);
    }
    let input = IngestInput {
        file_name: b["file_name"].as_str().unwrap_or("doc.txt").into(),
        mime_type: b["mime_type"].as_str().unwrap_or("text/plain").into(),
        raw_text: b["raw_text"].as_str().unwrap_or("").into(),
        uploaded_by: p.uid,
        scope_id: p.scope_id,
        allowed_roles: b["allowed_roles"].as_array().map(|a| {
            a.iter()
                .filter_map(|v| v.as_str().map(ToString::to_string))
                .collect()
        }),
        source_version: b["source_version"].as_i64().unwrap_or(1),
        expires_at: b["expires_at"].as_str().map(ToString::to_string),
    };
    match s.write().expect("ai lock").rag.ingest(input) {
        Ok(doc) => (StatusCode::OK, Json(json!({ "document": doc }))),
        Err(msg) => (StatusCode::BAD_REQUEST, Json(json!({ "detail": msg }))),
    }
}

pub async fn rag_list(State(s): State<SharedAiState>, h: HeaderMap) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    let p = match authenticate_headers(&h, &secret) {
        Ok(p) => p,
        Err(e) => return err_resp(e),
    };
    let docs = s.read().expect("ai lock").rag.list(&p.scope_id, &p.role);
    (StatusCode::OK, Json(json!({ "documents": docs })))
}

pub async fn rag_verify(
    State(s): State<SharedAiState>,
    h: HeaderMap,
    Path(id): Path<String>,
    Json(b): Json<Value>,
) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    let p = match authenticate_headers(&h, &secret) {
        Ok(p) => p,
        Err(e) => return err_resp(e),
    };
    if let Err(e) = p.require_permission("ai.document.verify") {
        return err_resp(e);
    }
    match s
        .write()
        .expect("ai lock")
        .rag
        .verify(&id, b["status"].as_str().unwrap_or(""))
    {
        Ok(doc) => (StatusCode::OK, Json(json!({ "document": doc }))),
        Err(msg) => (StatusCode::BAD_REQUEST, Json(json!({ "detail": msg }))),
    }
}

pub async fn rag_search(
    State(s): State<SharedAiState>,
    h: HeaderMap,
    Query(q): Query<SearchParams>,
) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    let p = match authenticate_headers(&h, &secret) {
        Ok(p) => p,
        Err(e) => return err_resp(e),
    };
    let hits = s.read().expect("ai lock").rag.search(
        &q.query,
        &p.scope_id,
        &p.role,
        q.top_k,
        q.verified_only,
        None,
    );
    (StatusCode::OK, Json(json!({ "matches": hits })))
}
