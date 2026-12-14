//! Session lifecycle Axum handlers: create, get, ingest events, upsert items, complete.

use crate::state::SharedAisrpState;
use aisrp_core::{
    DuplicatePolicy, EventOutcome, ProductResolutionResult, RecognitionEvent, ScanSession,
    ScanSessionEngine, ScanSessionItem, ScanSessionMode, SessionProcessResult,
};
use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct CreateSessionRequest {
    pub tenant_id: Option<String>,
    pub mode: Option<ScanSessionMode>,
    pub duplicate_policy: Option<DuplicatePolicy>,
}

#[derive(Debug, Serialize)]
pub struct EventIngestResponse {
    pub process: SessionProcessResult,
    pub resolution: ProductResolutionResult,
    pub session_item_count: usize,
    pub last_sequence: u64,
}

#[derive(Debug, Deserialize)]
pub struct CompleteSessionRequest {
    pub operation_type: String,
}

#[derive(Debug, Serialize)]
pub struct ApiErrorBody {
    pub error: String,
}

pub async fn post_create_session(
    State(state): State<SharedAisrpState>,
    Json(req): Json<CreateSessionRequest>,
) -> (StatusCode, Json<ScanSession>) {
    let mut guard = state.write().expect("aisrp state lock");
    let id = format!("sess-{:04}", guard.sessions.len() + 1);
    let tenant = req.tenant_id.unwrap_or_else(|| "default".into());
    let mode = req.mode.unwrap_or(ScanSessionMode::Sequential);
    let policy = req
        .duplicate_policy
        .unwrap_or(DuplicatePolicy::QuantityAccumulation);
    let session = ScanSessionEngine::create_session(id.clone(), tenant, mode, policy);
    guard.sessions.insert(id, session.clone());
    (StatusCode::CREATED, Json(session))
}

pub async fn get_session(
    State(state): State<SharedAisrpState>,
    Path(id): Path<String>,
) -> Result<Json<ScanSession>, (StatusCode, Json<ApiErrorBody>)> {
    let guard = state.read().expect("aisrp state lock");
    guard.sessions.get(&id).cloned().map(Json).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(ApiErrorBody {
                error: format!("Session {} not found", id),
            }),
        )
    })
}

pub async fn post_session_event(
    State(state): State<SharedAisrpState>,
    Path(id): Path<String>,
    Json(mut event): Json<RecognitionEvent>,
) -> Result<(StatusCode, Json<EventIngestResponse>), (StatusCode, Json<ApiErrorBody>)> {
    let mut guard = state.write().expect("aisrp state lock");
    let tenant_id = guard
        .sessions
        .get(&id)
        .map(|s| s.tenant_id.clone())
        .ok_or_else(|| {
            (
                StatusCode::NOT_FOUND,
                Json(ApiErrorBody {
                    error: format!("Session {} not found", id),
                }),
            )
        })?;

    event.session_id = id.clone();
    let resolution = guard.index.resolve(&tenant_id, &event);
    let unit = resolution
        .matched_product_id
        .as_deref()
        .and_then(|pid| {
            guard
                .index
                .products
                .iter()
                .find(|p| p.tenant_id == tenant_id && p.product_id == pid)
        })
        .map(|p| p.unit.clone())
        .unwrap_or_else(|| "ADET".into());

    let session = guard.sessions.get_mut(&id).expect("session checked above");
    let process = ScanSessionEngine::apply_event(session, event, resolution.clone(), &unit);
    let status = match process.outcome {
        EventOutcome::StaleSequence
        | EventOutcome::DuplicatePolicyBlocked
        | EventOutcome::SessionCompleted => StatusCode::CONFLICT,
        EventOutcome::Accepted | EventOutcome::DuplicateEventId => StatusCode::OK,
    };
    let resp = EventIngestResponse {
        process,
        resolution,
        session_item_count: session.items.len(),
        last_sequence: session.last_sequence,
    };
    Ok((status, Json(resp)))
}

pub async fn post_session_item(
    State(state): State<SharedAisrpState>,
    Path(id): Path<String>,
    Json(item): Json<ScanSessionItem>,
) -> Result<Json<ScanSession>, (StatusCode, Json<ApiErrorBody>)> {
    let mut guard = state.write().expect("aisrp state lock");
    let session = guard.sessions.get_mut(&id).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(ApiErrorBody {
                error: format!("Session {} not found", id),
            }),
        )
    })?;
    ScanSessionEngine::upsert_item(session, item)
        .map_err(|e| (StatusCode::BAD_REQUEST, Json(ApiErrorBody { error: e })))?;
    Ok(Json(session.clone()))
}

pub async fn post_complete_session(
    State(state): State<SharedAisrpState>,
    Path(id): Path<String>,
    Json(req): Json<CompleteSessionRequest>,
) -> Result<Json<ScanSession>, (StatusCode, Json<ApiErrorBody>)> {
    let mut guard = state.write().expect("aisrp state lock");
    let (completed_session, tenant_id, item_count) = {
        let session = guard.sessions.get_mut(&id).ok_or_else(|| {
            (
                StatusCode::NOT_FOUND,
                Json(ApiErrorBody {
                    error: format!("Session {} not found", id),
                }),
            )
        })?;
        ScanSessionEngine::complete_session(session, &req.operation_type)
            .map_err(|e| (StatusCode::BAD_REQUEST, Json(ApiErrorBody { error: e })))?;
        (
            session.clone(),
            session.tenant_id.clone(),
            session.items.len(),
        )
    };
    guard.record_delta(
        &tenant_id,
        "scan_session",
        &id,
        "SESSION_COMPLETED",
        format!("Completed {} with {} items", req.operation_type, item_count),
    );
    Ok(Json(completed_session))
}
