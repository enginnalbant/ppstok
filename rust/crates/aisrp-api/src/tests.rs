//! End-to-end Axum router tests exercising all 12 `/api/v1/aisrp/*` HTTP endpoints.

use crate::build_router;
use crate::state::AisrpState;
use serde_json::{json, Value};
use std::net::SocketAddr;
use std::sync::{Arc, RwLock};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

async fn spawn_server() -> SocketAddr {
    let shared = Arc::new(RwLock::new(AisrpState::bootstrap()));
    let app = build_router(shared);
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind ephemeral port");
    let addr = listener.local_addr().expect("local addr");
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    addr
}

async fn http_json(
    addr: SocketAddr,
    method: &str,
    path: &str,
    body: Option<Value>,
) -> (u16, Value) {
    let payload = body.map(|b| b.to_string()).unwrap_or_default();
    let req = format!(
        "{method} {path} HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{payload}",
        payload.len()
    );
    let mut stream = TcpStream::connect(addr).await.expect("connect test server");
    stream
        .write_all(req.as_bytes())
        .await
        .expect("write http request");
    let mut raw = Vec::new();
    stream
        .read_to_end(&mut raw)
        .await
        .expect("read http response");
    let text = String::from_utf8_lossy(&raw);
    let (head, body_str) = text.split_once("\r\n\r\n").expect("http split");
    let status: u16 = head
        .lines()
        .next()
        .and_then(|l| l.split_whitespace().nth(1))
        .and_then(|c| c.parse().ok())
        .expect("parse http status");
    let json_val: Value = serde_json::from_str(body_str.trim()).unwrap_or(Value::Null);
    (status, json_val)
}

#[tokio::test]
async fn test_session_endpoints_lifecycle_and_guards() {
    let addr = spawn_server().await;

    let (st, created) = http_json(
        addr,
        "POST",
        "/api/v1/aisrp/sessions",
        Some(json!({ "tenant_id": "default", "mode": "sequential", "duplicate_policy": "quantity_accumulation" })),
    )
    .await;
    assert_eq!(st, 201);
    let sid = created["id"].as_str().expect("session id").to_string();

    let (st, fetched) =
        http_json(addr, "GET", &format!("/api/v1/aisrp/sessions/{sid}"), None).await;
    assert_eq!(st, 200);
    assert_eq!(fetched["id"], sid);

    let ev1 = json!({
        "event_id": "ev-101", "session_id": sid, "sequence": 1, "source": "barcode",
        "raw_value": "8690000000012", "normalized_value": null, "format": "EAN_13",
        "confidence": 0.99, "timestamp": 1700000001u64
    });
    let (st, r1) = http_json(
        addr,
        "POST",
        &format!("/api/v1/aisrp/sessions/{sid}/events"),
        Some(ev1.clone()),
    )
    .await;
    assert_eq!(st, 200);
    assert_eq!(r1["process"]["outcome"], "accepted");
    assert_eq!(r1["resolution"]["status"], "exact_match");

    let (st, dup) = http_json(
        addr,
        "POST",
        &format!("/api/v1/aisrp/sessions/{sid}/events"),
        Some(ev1),
    )
    .await;
    assert_eq!(st, 200);
    assert_eq!(dup["process"]["outcome"], "duplicate_event_id");

    let stale = json!({
        "event_id": "ev-stale", "session_id": sid, "sequence": 1, "source": "barcode",
        "raw_value": "8690000000012", "normalized_value": null, "format": "EAN_13",
        "confidence": 0.99, "timestamp": 1700000002u64
    });
    let (st, stale_resp) = http_json(
        addr,
        "POST",
        &format!("/api/v1/aisrp/sessions/{sid}/events"),
        Some(stale),
    )
    .await;
    assert_eq!(st, 409);
    assert_eq!(stale_resp["process"]["outcome"], "stale_sequence");

    let manual_item = json!({
        "id": "item-manual-1", "product_id": "prod-blt-002", "product_code": "BLT-M8-50",
        "product_name": "Paslanmaz Çelik Civata M8 50mm", "quantity": 4.0, "unit": "ADET",
        "serial_numbers": [], "batch_number": "LOT-9", "expiration_date": null,
        "resolution_status": "exact_match", "confidence": 1.0, "last_event_id": "manual-1",
        "match_explanation": "Operator confirmed"
    });
    let (st, with_item) = http_json(
        addr,
        "POST",
        &format!("/api/v1/aisrp/sessions/{sid}/items"),
        Some(manual_item),
    )
    .await;
    assert_eq!(st, 200);
    assert_eq!(with_item["items"].as_array().expect("items").len(), 2);

    let (st, done) = http_json(
        addr,
        "POST",
        &format!("/api/v1/aisrp/sessions/{sid}/complete"),
        Some(json!({ "operation_type": "RECEIVE" })),
    )
    .await;
    assert_eq!(st, 200);
    assert_eq!(done["completed"], true);
    assert_eq!(done["draft_operation_type"], "RECEIVE");
}

#[tokio::test]
async fn test_intelligence_endpoints_resolve_label_search_feedback_delta_models() {
    let addr = spawn_server().await;

    let (st, res) = http_json(
        addr,
        "POST",
        "/api/v1/aisrp/resolve",
        Some(json!({
            "tenant_id": "default",
            "event": {
                "event_id": "r-1", "session_id": "s", "sequence": 1, "source": "barcode",
                "raw_value": "(01)08690000000029(10)L88(17)280501(21)SER5", "normalized_value": null,
                "format": "GS1_128", "confidence": 0.99, "timestamp": 1700000010u64
            }
        })),
    )
    .await;
    assert_eq!(st, 200);
    assert_eq!(res["status"], "exact_match");
    assert_eq!(res["matched_product_id"], "prod-blt-002");

    let (st, batch) = http_json(
        addr,
        "POST",
        "/api/v1/aisrp/resolve/batch",
        Some(json!({
            "tenant_id": "default",
            "events": [
                { "event_id": "b-1", "session_id": "s", "sequence": 1, "source": "manual", "raw_value": "RF-SPR-RED", "normalized_value": null, "format": null, "confidence": 1.0, "timestamp": 1u64 },
                { "event_id": "b-2", "session_id": "s", "sequence": 2, "source": "barcode", "raw_value": "8690000000019", "normalized_value": null, "format": "EAN_13", "confidence": 1.0, "timestamp": 2u64 }
            ]
        })),
    )
    .await;
    assert_eq!(st, 200);
    assert_eq!(batch["count"], 2);
    assert_eq!(batch["results"][0]["status"], "exact_match");
    assert_eq!(batch["results"][1]["status"], "invalid_input");

    let (st, lbl) = http_json(
        addr,
        "POST",
        "/api/v1/aisrp/labels/analyze",
        Some(json!({ "raw_text": "SKU: BLT-M8-50\nPaslanmaz M8 50mm\nLOT: L42\nSN: S99" })),
    )
    .await;
    assert_eq!(st, 200);
    assert_eq!(lbl["stock_code_candidate"], "BLT-M8-50");
    assert_eq!(lbl["batch_number"], "L42");
    assert_eq!(lbl["attributes"]["thread"], "M8");

    let (st, sem) = http_json(
        addr,
        "POST",
        "/api/v1/aisrp/search/semantic",
        Some(json!({ "tenant_id": "default", "query": "Reformer yay kirmizi", "embedding": [0.9, 0.2, 0.1], "limit": 3 })),
    )
    .await;
    assert_eq!(st, 200);
    assert_eq!(sem["candidates"][0]["product_id"], "prod-rf-001");

    let (st, fb) = http_json(
        addr,
        "POST",
        "/api/v1/aisrp/feedback",
        Some(json!({
            "id": "fb-1", "tenant_id": "default", "event_id": "r-1",
            "original_input": "Agir Kirmizi Yay", "recognition_output": "unmatched",
            "candidate_product_ids": ["prod-rf-001"], "selected_product_id": "prod-rf-001",
            "added_alias": "Agir Kirmizi Yay", "verification_status": "verified",
            "model_version": "2.1.0", "reason": "Operator verified"
        })),
    )
    .await;
    assert_eq!(st, 200);
    assert_eq!(fb["accepted"], true);
    assert_eq!(fb["promoted_alias"], "agir kirmizi yay");

    let (st, delta) = http_json(
        addr,
        "GET",
        "/api/v1/aisrp/index/delta?since=1&tenant_id=default",
        None,
    )
    .await;
    assert_eq!(st, 200);
    assert_eq!(delta["entries"].as_array().expect("delta entries").len(), 1);

    let (st, models) = http_json(addr, "GET", "/api/v1/aisrp/models/status", None).await;
    assert_eq!(st, 200);
    assert!(models["models"].as_array().expect("models").len() >= 2);
    assert_eq!(models["verified_aliases_count"], 1);
}
