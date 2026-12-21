//! Axum routes for reports, learning, memory & 10-case golden evaluation.

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use serde_json::{json, Value};

use crate::analytics::{
    build_analytics_kpi_snapshot, build_excel_report_spec, build_pdf_report_spec,
};
use crate::auth::authenticate_headers;
use crate::routes_gw_rag::err_resp;
use crate::SharedAiState;

fn parse_cols_rows(b: &Value) -> (Vec<String>, Vec<Vec<Value>>) {
    let cols = b["columns"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|v| v.as_str().map(ToString::to_string))
                .collect()
        })
        .unwrap_or_default();
    let rows = b["rows"]
        .as_array()
        .map(|a| a.iter().filter_map(|v| v.as_array().cloned()).collect())
        .unwrap_or_default();
    (cols, rows)
}

pub async fn report_kpi(
    State(s): State<SharedAiState>,
    h: HeaderMap,
    Json(b): Json<Value>,
) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    if let Err(e) = authenticate_headers(&h, &secret) {
        return err_resp(e);
    }
    (StatusCode::OK, Json(build_analytics_kpi_snapshot(&b)))
}

pub async fn report_pdf(
    State(s): State<SharedAiState>,
    h: HeaderMap,
    Json(b): Json<Value>,
) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    if let Err(e) = authenticate_headers(&h, &secret) {
        return err_resp(e);
    }
    let (cols, rows) = parse_cols_rows(&b);
    let spec = build_pdf_report_spec(
        b["report_type"].as_str().unwrap_or("executive_summary"),
        b["title"].as_str().unwrap_or("İşletme Raporu"),
        &cols,
        &rows,
    );
    (StatusCode::OK, Json(spec))
}

pub async fn report_excel(
    State(s): State<SharedAiState>,
    h: HeaderMap,
    Json(b): Json<Value>,
) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    if let Err(e) = authenticate_headers(&h, &secret) {
        return err_resp(e);
    }
    let (cols, rows) = parse_cols_rows(&b);
    let spec = build_excel_report_spec(
        b["report_type"].as_str().unwrap_or("executive_summary"),
        b["title"].as_str().unwrap_or("İşletme Raporu"),
        &cols,
        &rows,
    );
    (StatusCode::OK, Json(spec))
}

pub async fn learning_snap(State(s): State<SharedAiState>, h: HeaderMap) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    if let Err(e) = authenticate_headers(&h, &secret) {
        return err_resp(e);
    }
    (
        StatusCode::OK,
        Json(s.read().expect("ai lock").learning.snapshot()),
    )
}

pub async fn learning_feedback(
    State(s): State<SharedAiState>,
    h: HeaderMap,
    Json(b): Json<Value>,
) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    let p = match authenticate_headers(&h, &secret) {
        Ok(p) => p,
        Err(e) => return err_resp(e),
    };
    let res = s.write().expect("ai lock").learning.record_feedback(
        b["message_id"].as_str().unwrap_or(""),
        b["decision"].as_str().unwrap_or(""),
        b["reason"].as_str(),
        &p.uid,
        b["instruction"].as_str().unwrap_or(""),
        b["output"].as_str().unwrap_or(""),
    );
    (StatusCode::OK, Json(res))
}

pub async fn memory_delete(
    State(s): State<SharedAiState>,
    h: HeaderMap,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    if let Err(e) = authenticate_headers(&h, &secret) {
        return err_resp(e);
    }
    let deleted = s.write().expect("ai lock").learning.delete_memory(&id);
    (StatusCode::OK, Json(json!({ "deleted": deleted })))
}

pub async fn eval_run(
    State(s): State<SharedAiState>,
    h: HeaderMap,
    Path(mid): Path<String>,
) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    let p = match authenticate_headers(&h, &secret) {
        Ok(p) => p,
        Err(e) => return err_resp(e),
    };
    if let Err(e) = p.require_permission("ai.action.approve") {
        return err_resp(e);
    }
    let run = s.write().expect("ai lock").eval.run_benchmark(&mid);
    (StatusCode::OK, Json(json!({ "run": run })))
}

pub async fn eval_state(State(s): State<SharedAiState>, h: HeaderMap) -> impl IntoResponse {
    let secret = s.read().expect("ai lock").auth_secret.clone();
    if let Err(e) = authenticate_headers(&h, &secret) {
        return err_resp(e);
    }
    (
        StatusCode::OK,
        Json(s.read().expect("ai lock").eval.state()),
    )
}
