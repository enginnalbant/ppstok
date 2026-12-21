//! Pure monotonic stock & reservation projection transitions.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::envelope::{OutboxEnvelope, PermanentEnvelopeError};

pub const STOCK_EVENT_TYPES: &[&str] = &[
    "StockReceived",
    "StockIssued",
    "StockTransferred",
    "StockAdjusted",
    "StockReserved",
    "StockReleased",
];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct StockProjectionState {
    pub inventory_scope_id: String,
    pub part_id: String,
    pub product_code: String,
    pub last_source_version: i64,
    pub last_event_id: String,
    pub projected_qty: f64,
    pub reserved_qty: f64,
    pub last_warehouse_id: Option<String>,
    pub last_location_id: Option<String>,
    pub last_movement_type: String,
}

#[derive(Debug, Clone, PartialEq)]
pub enum TransitionOutcome {
    NonStockPassthrough,
    StaleVersionSkipped,
    Applied(StockProjectionState),
}

fn round4(v: f64) -> f64 {
    (v * 10_000.0).round() / 10_000.0
}

fn opt_str<'a>(obj: &'a serde_json::Map<String, Value>, keys: &[&str]) -> Option<&'a str> {
    keys.iter().find_map(|k| {
        obj.get(*k)
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
    })
}

pub fn evaluate_stock_projection_transition(
    existing: Option<&StockProjectionState>,
    env: &OutboxEnvelope,
) -> Result<TransitionOutcome, PermanentEnvelopeError> {
    if !STOCK_EVENT_TYPES.contains(&env.event_type.as_str()) {
        return Ok(TransitionOutcome::NonStockPassthrough);
    }
    let Some(payload) = env.payload.as_object() else {
        return Err(PermanentEnvelopeError(
            "Stock payload must be an object".into(),
        ));
    };
    let part_id = opt_str(payload, &["partId", "productCode"])
        .unwrap_or(env.aggregate_id.as_str())
        .trim()
        .to_string();
    if part_id.is_empty() {
        return Err(PermanentEnvelopeError(
            "Stock event missing partId/productCode".into(),
        ));
    }
    if let Some(prev) = existing {
        if env.source_version <= prev.last_source_version {
            return Ok(TransitionOutcome::StaleVersionSkipped);
        }
    }
    let prev_qty = existing.map_or(0.0, |s| s.projected_qty);
    let prev_res = existing.map_or(0.0, |s| s.reserved_qty);
    let movement_qty = payload
        .get("movementQty")
        .or_else(|| payload.get("quantity"))
        .filter(|v| !v.is_boolean())
        .and_then(Value::as_f64)
        .unwrap_or(0.0);

    let next_qty = if let Some(rq) = payload
        .get("resultingQty")
        .filter(|v| !v.is_boolean())
        .and_then(Value::as_f64)
    {
        rq
    } else if let Some(d) = payload
        .get("quantityDelta")
        .filter(|v| !v.is_boolean())
        .and_then(Value::as_f64)
    {
        prev_qty + d
    } else if env.event_type == "StockReceived" {
        prev_qty + movement_qty.abs()
    } else if env.event_type == "StockIssued" {
        prev_qty - movement_qty.abs()
    } else {
        prev_qty
    };

    let next_res = if env.event_type == "StockReserved" {
        (prev_res + movement_qty.abs()).max(0.0)
    } else if env.event_type == "StockReleased" {
        (prev_res - movement_qty.abs()).max(0.0)
    } else {
        prev_res
    };

    let scope_id = opt_str(payload, &["inventoryScopeId"])
        .unwrap_or("default")
        .to_string();
    let product_code = opt_str(payload, &["productCode"])
        .unwrap_or(&part_id)
        .to_string();
    let wh = opt_str(payload, &["targetWarehouseId", "warehouseId"])
        .map(ToString::to_string)
        .or_else(|| existing.and_then(|s| s.last_warehouse_id.clone()));
    let loc = opt_str(payload, &["targetLocationId", "locationId"])
        .map(ToString::to_string)
        .or_else(|| existing.and_then(|s| s.last_location_id.clone()));

    Ok(TransitionOutcome::Applied(StockProjectionState {
        inventory_scope_id: scope_id,
        part_id,
        product_code,
        last_source_version: env.source_version,
        last_event_id: env.event_id.clone(),
        projected_qty: round4(next_qty),
        reserved_qty: round4(next_res),
        last_warehouse_id: wh,
        last_location_id: loc,
        last_movement_type: opt_str(payload, &["lifecycleKind"])
            .unwrap_or(&env.event_type)
            .to_string(),
    }))
}
