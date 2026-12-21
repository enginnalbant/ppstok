//! Comprehensive tests for Rust event-worker crate.

use event_worker::envelope::{normalize_outbox_envelope, SUPPORTED_EVENT_TYPES};
use event_worker::event_router::build_graph_projection;
use event_worker::relay::InMemoryOutboxRelay;
use event_worker::retry_policy::classify_failure;
use event_worker::stock_transition::{evaluate_stock_projection_transition, TransitionOutcome};
use serde_json::json;

#[test]
fn covers_all_21_canonical_events_and_rejects_poison_envelopes() {
    assert_eq!(SUPPORTED_EVENT_TYPES.len(), 21);
    let bad = json!({ "eventId": "e1", "eventType": "UnknownEvent", "aggregateType": "Product" });
    assert!(normalize_outbox_envelope(&bad).is_err());

    let transfer = json!({
        "eventVersion": 1, "eventId": "evt_tr_1", "eventType": "StockTransferred",
        "aggregateType": "StockMovement", "aggregateId": "mv_1",
        "sourceSystem": "CORE_FIRESTORE", "sourceVersion": 3,
        "idempotencyKey": "idem_tr_1", "correlationId": "corr_1", "actor": "op1",
        "payload": { "partId": "P1", "productCode": "SAC-5", "warehouseId": "W1", "targetWarehouseId": "W2", "movementQty": 10 }
    });
    let proj = build_graph_projection(&transfer).unwrap();
    let rels: Vec<&str> = proj["edges"]
        .as_array()
        .unwrap()
        .iter()
        .map(|e| e["type"].as_str().unwrap())
        .collect();
    assert!(rels.contains(&"MOVED_FROM") && rels.contains(&"MOVED_TO"));
}

#[test]
fn backoff_dlq_and_monotonic_stock_transitions() {
    let f1 = classify_failure(false, 1, 5, 1000, 2.0, 300.0);
    assert_eq!(f1.next_status, "FAILED");
    assert_eq!(f1.backoff_seconds, Some(2.0));
    let f_perm = classify_failure(true, 1, 5, 1000, 2.0, 300.0);
    assert_eq!(f_perm.failure_category, "PERMANENT_VALIDATION");
    let f_max = classify_failure(false, 5, 5, 1000, 2.0, 300.0);
    assert_eq!(f_max.failure_category, "RETRY_EXHAUSTED");

    let e2 = normalize_outbox_envelope(&json!({
        "eventId": "e2", "eventType": "StockReceived", "aggregateType": "StockMovement",
        "aggregateId": "m2", "sourceVersion": 2, "idempotencyKey": "k2", "correlationId": "c2", "actor": "u",
        "payload": { "partId": "P1", "movementQty": 25 }
    })).unwrap();
    let TransitionOutcome::Applied(s2) = evaluate_stock_projection_transition(None, &e2).unwrap()
    else {
        panic!("expected Applied");
    };
    assert_eq!(s2.projected_qty, 25.0);

    let stale = normalize_outbox_envelope(&json!({
        "eventId": "e1_old", "eventType": "StockIssued", "aggregateType": "StockMovement",
        "aggregateId": "m1", "sourceVersion": 1, "idempotencyKey": "k1", "correlationId": "c1", "actor": "u",
        "payload": { "partId": "P1", "movementQty": 100 }
    })).unwrap();
    assert_eq!(
        evaluate_stock_projection_transition(Some(&s2), &stale).unwrap(),
        TransitionOutcome::StaleVersionSkipped
    );
}

#[test]
fn relay_is_crash_safe_and_routes_malformed_to_dlq() {
    let mut relay = InMemoryOutboxRelay::default();
    let batch = vec![
        json!({
            "eventId": "ev_ok", "eventType": "StockReceived", "aggregateType": "StockMovement",
            "aggregateId": "a1", "sourceVersion": 1, "idempotencyKey": "ik_1", "correlationId": "c1", "actor": "u",
            "occurredAt": "2026-12-21T10:00:00Z", "payload": { "partId": "P1", "quantity": 12 }
        }),
        json!({ "eventId": "ev_bad", "eventType": "POISON" }),
    ];
    let r1 = relay.ingest_batch(&batch);
    assert_eq!(r1["inserted"], 1);
    assert_eq!(r1["dlq_routed"], 1);
    let r2 = relay.ingest_batch(&batch);
    assert_eq!(r2["inserted"], 0);
    assert_eq!(r2["duplicates"], 1);
    assert_eq!(
        relay.projections[&("default".into(), "P1".into())].projected_qty,
        12.0
    );
}
