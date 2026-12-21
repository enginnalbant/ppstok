//! Versioned Outbox Event Envelope Normalizer & Validator.

use serde_json::Value;

pub use crate::envelope_types::{
    OutboxEnvelope, PermanentEnvelopeError, SUPPORTED_AGGREGATE_TYPES, SUPPORTED_ENVELOPE_VERSIONS,
    SUPPORTED_EVENT_TYPES, SUPPORTED_SOURCE_SYSTEMS,
};

fn pick<'a>(obj: &'a serde_json::Map<String, Value>, keys: &[&str]) -> Option<&'a Value> {
    keys.iter()
        .find_map(|k| obj.get(*k).filter(|v| !v.is_null()))
}

fn req_str(
    obj: &serde_json::Map<String, Value>,
    label: &str,
    keys: &[&str],
    max_len: usize,
) -> Result<String, PermanentEnvelopeError> {
    let raw = pick(obj, keys).and_then(Value::as_str).unwrap_or("").trim();
    if raw.is_empty() {
        return Err(PermanentEnvelopeError(format!(
            "Missing or invalid required field: {label}"
        )));
    }
    if raw.chars().count() > max_len {
        return Err(PermanentEnvelopeError(format!(
            "Field {label} exceeds max length {max_len}"
        )));
    }
    Ok(raw.to_string())
}

fn req_pos_int(
    obj: &serde_json::Map<String, Value>,
    label: &str,
    keys: &[&str],
    default: Option<i64>,
) -> Result<i64, PermanentEnvelopeError> {
    match pick(obj, keys) {
        None => default.ok_or_else(|| {
            PermanentEnvelopeError(format!("Missing required integer field: {label}"))
        }),
        Some(v) if v.is_boolean() => Err(PermanentEnvelopeError(format!(
            "Field {label} must be a positive integer"
        ))),
        Some(v) => v.as_i64().filter(|n| *n >= 1).ok_or_else(|| {
            PermanentEnvelopeError(format!(
                "Field {label} must be a positive integer, got: {v}"
            ))
        }),
    }
}

pub fn extract_stock_quantity(payload: &Value) -> Result<f64, PermanentEnvelopeError> {
    let Some(obj) = payload.as_object() else {
        return Ok(0.0);
    };
    for key in ["movementQty", "quantityDelta", "quantity"] {
        if let Some(val) = obj.get(key).filter(|v| !v.is_null()) {
            if val.is_boolean() {
                continue;
            }
            if let Some(n) = val.as_f64() {
                return Ok(n);
            }
            if let Some(s) = val.as_str() {
                return s.parse::<f64>().map_err(|_| {
                    PermanentEnvelopeError(format!(
                        "Invalid numeric stock payload field {key}: {val}"
                    ))
                });
            }
            return Err(PermanentEnvelopeError(format!(
                "Invalid numeric stock payload field {key}: {val}"
            )));
        }
    }
    Ok(0.0)
}

pub fn normalize_outbox_envelope(raw: &Value) -> Result<OutboxEnvelope, PermanentEnvelopeError> {
    let obj = raw
        .as_object()
        .ok_or_else(|| PermanentEnvelopeError("Outbox envelope must be a JSON object".into()))?;
    let event_version = req_pos_int(
        obj,
        "event_version",
        &["event_version", "eventVersion"],
        Some(1),
    )?;
    if !SUPPORTED_ENVELOPE_VERSIONS.contains(&event_version) {
        return Err(PermanentEnvelopeError(format!(
            "Unsupported event_version: {event_version}"
        )));
    }
    let event_id = req_str(obj, "event_id", &["event_id", "eventId", "id"], 128)?;
    let event_type = req_str(obj, "event_type", &["event_type", "eventType"], 64)?;
    if !SUPPORTED_EVENT_TYPES.contains(&event_type.as_str()) {
        return Err(PermanentEnvelopeError(format!(
            "Unknown outbox event_type: {event_type}"
        )));
    }
    let aggregate_type = req_str(
        obj,
        "aggregate_type",
        &["aggregate_type", "aggregateType"],
        64,
    )?;
    if !SUPPORTED_AGGREGATE_TYPES.contains(&aggregate_type.as_str()) {
        return Err(PermanentEnvelopeError(format!(
            "Unknown aggregate_type: {aggregate_type}"
        )));
    }
    let aggregate_id = req_str(obj, "aggregate_id", &["aggregate_id", "aggregateId"], 128)?;
    let source_system = pick(obj, &["source_system", "sourceSystem"])
        .and_then(Value::as_str)
        .unwrap_or("CORE_FIRESTORE")
        .trim()
        .to_string();
    if !SUPPORTED_SOURCE_SYSTEMS.contains(&source_system.as_str()) {
        return Err(PermanentEnvelopeError(format!(
            "Unsupported source_system: {source_system}"
        )));
    }
    let source_version = req_pos_int(
        obj,
        "source_version",
        &["source_version", "sourceVersion"],
        None,
    )?;
    let idempotency_key = req_str(
        obj,
        "idempotency_key",
        &["idempotency_key", "idempotencyKey"],
        160,
    )?;
    let correlation_id = req_str(
        obj,
        "correlation_id",
        &["correlation_id", "correlationId"],
        128,
    )?;
    let actor = req_str(obj, "actor", &["actor"], 120)?;
    let payload = obj
        .get("payload")
        .filter(|v| v.is_object())
        .cloned()
        .ok_or_else(|| PermanentEnvelopeError("Outbox payload must be a JSON object".into()))?;
    let occurred_at = pick(obj, &["occurred_at", "occurredAt"])
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .map(|s| s.trim().chars().take(64).collect())
        .unwrap_or_else(|| "1970-01-01T00:00:00Z".into());
    let attempt_count = pick(obj, &["attempt_count", "attemptCount"])
        .filter(|v| !v.is_boolean())
        .and_then(Value::as_i64)
        .filter(|n| *n >= 0)
        .unwrap_or(0);
    Ok(OutboxEnvelope {
        event_version,
        event_id,
        event_type,
        aggregate_type,
        aggregate_id,
        source_system,
        source_version,
        idempotency_key,
        correlation_id,
        actor,
        payload,
        occurred_at,
        attempt_count,
    })
}
