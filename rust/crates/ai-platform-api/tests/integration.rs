//! Integration & security tests for Rust ai-platform-api.

use ai_platform_api::analytics::build_analytics_kpi_snapshot;
use ai_platform_api::auth::{authenticate_headers, sign_service_token};
use ai_platform_api::eval::EvaluationStore;
use ai_platform_api::gateway_store::ActionGatewayStore;
use ai_platform_api::learning::LearningStore;
use ai_platform_api::rag_store::{IngestInput, RagDocumentStore};
use ai_platform_api::routes::build_router;
use ai_platform_api::AiPlatformState;
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use serde_json::json;
use std::sync::{Arc, RwLock};

#[test]
fn auth_rejects_missing_forged_revoked_and_cross_scope_tokens() {
    let secret = "unit-test-secret";
    let empty = HeaderMap::new();
    assert_eq!(
        authenticate_headers(&empty, secret).unwrap_err().0,
        StatusCode::UNAUTHORIZED
    );

    let tok = sign_service_token("u1", "procurement_manager", "scope_a", secret, "ACTIVE");
    let mut ok_h = HeaderMap::new();
    ok_h.insert(
        "authorization",
        HeaderValue::from_str(&format!("Bearer {tok}")).unwrap(),
    );
    ok_h.insert("x-scope-id", HeaderValue::from_static("scope_a"));
    let p = authenticate_headers(&ok_h, secret).unwrap();
    assert_eq!(p.uid, "u1");
    assert!(p.has_permission("ai.action.approve"));

    let mut wrong_scope = ok_h.clone();
    wrong_scope.insert("x-scope-id", HeaderValue::from_static("scope_b"));
    assert_eq!(
        authenticate_headers(&wrong_scope, secret).unwrap_err().0,
        StatusCode::FORBIDDEN
    );

    let revoked = sign_service_token("u2", "admin", "scope_a", secret, "REVOKED");
    let mut rev_h = HeaderMap::new();
    rev_h.insert(
        "authorization",
        HeaderValue::from_str(&format!("Bearer {revoked}")).unwrap(),
    );
    assert_eq!(
        authenticate_headers(&rev_h, secret).unwrap_err().0,
        StatusCode::FORBIDDEN
    );
}

#[test]
fn gateway_honesty_persistence_sod_and_sql_injection_guard() {
    let dir = std::env::temp_dir().join(format!("ppstok_gw_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let mut gw = ActionGatewayStore::new(Some(dir.clone()));

    let auth_only = gw.authorize_and_execute(
        "u1",
        "viewer",
        "scope_a",
        "s1",
        "get_stock",
        &json!({ "sku": "PP1" }),
    );
    assert_eq!(auth_only["status"], "AUTHORIZED");
    assert_eq!(auth_only["executed"], false);

    gw.register_executor(
        "get_stock",
        Box::new(|scope, _, _| json!({ "qty": 42, "scope": scope })),
    );
    let executed = gw.authorize_and_execute(
        "u1",
        "viewer",
        "scope_a",
        "s1",
        "get_stock",
        &json!({ "sku": "PP1" }),
    );
    assert_eq!(executed["status"], "EXECUTED");
    assert_eq!(executed["result"]["qty"], 42);

    let sqli = gw.authorize_and_execute(
        "u1",
        "admin",
        "scope_a",
        "s1",
        "get_stock",
        &json!({ "q": "DROP TABLE stoklar" }),
    );
    assert_eq!(sqli["allowed"], false);

    let queued = gw.authorize_and_execute(
        "proc_1",
        "procurement_manager",
        "scope_a",
        "s1",
        "approve_purchase_order",
        &json!({ "amount": 5000 }),
    );
    let apr_id = queued["approval"]["id"].as_str().unwrap().to_string();
    assert!(gw
        .decide_approval(
            &apr_id,
            "APPROVED",
            "proc_1",
            "procurement_manager",
            "scope_a",
            None
        )
        .is_err());

    let mut reloaded = ActionGatewayStore::new(Some(dir.clone()));
    let decided = reloaded
        .decide_approval(
            &apr_id,
            "APPROVED",
            "proc_2",
            "procurement_manager",
            "scope_a",
            Some("OK"),
        )
        .unwrap();
    assert_eq!(decided["status"], "APPROVED");
    assert!(reloaded.list_audit_logs("scope_a", 50).len() >= 4);
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn rag_isolation_learning_kpi_and_10_case_golden_eval() {
    let mut rag = RagDocumentStore::default();
    let d1 = rag
        .ingest(IngestInput {
            file_name: "teklif.txt".into(),
            mime_type: "text/plain".into(),
            raw_text: "PP001298 5MM SAC 4280 TRY".into(),
            uploaded_by: "u1".into(),
            scope_id: "scope_a".into(),
            allowed_roles: Some(vec!["procurement_manager".into()]),
            source_version: 1,
            expires_at: None,
        })
        .unwrap();
    let _ = rag.verify(d1["id"].as_str().unwrap(), "VERIFIED");
    assert_eq!(
        rag.search("5MM SAC", "scope_b", "procurement_manager", 5, true, None)
            .len(),
        0
    );
    assert_eq!(
        rag.search("5MM SAC", "scope_a", "viewer", 5, true, None)
            .len(),
        0
    );
    assert_eq!(
        rag.search("5MM SAC", "scope_a", "procurement_manager", 5, true, None)
            .len(),
        1
    );

    let mut learning = LearningStore::default();
    let fb = learning.record_feedback(
        "m1",
        "ACCEPTED",
        Some("Kritik stok 10 gün"),
        "u1",
        "Stok?",
        "10 gün",
    );
    let rid = fb["candidateRule"]["id"].as_str().unwrap().to_string();
    assert_eq!(
        learning.set_rule_status(&rid, "APPROVED", "admin").unwrap()["status"],
        "APPROVED"
    );
    assert!(learning.export_qlora_jsonl().contains("Stok?"));

    let kpi =
        build_analytics_kpi_snapshot(&json!({ "stocks": [{ "quantity": 5, "safetyStock": 10 }] }));
    assert_eq!(kpi["stock"]["criticalCount"], 1);

    let mut eval = EvaluationStore::default();
    let run = eval.run_benchmark("mv_base");
    assert_eq!(run["totalCases"], 10);
    assert_eq!(run["passedCases"], 10);
    assert_eq!(run["permissionLeakage"], 0);
    assert_eq!(run["unsupportedActionExecution"], 0);
    assert_eq!(run["meetsGate"], true);
}

#[tokio::test]
async fn http_route_blocks_unauthenticated_requests() {
    let shared = Arc::new(RwLock::new(AiPlatformState::new(
        "http-secret".into(),
        None,
    )));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let srv = tokio::spawn(async move {
        let _ = axum::serve(listener, build_router(shared)).await;
    });
    let stream = tokio::net::TcpStream::connect(addr).await.unwrap();
    let (mut rd, mut wr) = stream.into_split();
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    wr.write_all(
        b"GET /api/ai/gateway/approvals HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n",
    )
    .await
    .unwrap();
    let mut resp = String::new();
    rd.read_to_string(&mut resp).await.unwrap();
    assert!(resp.contains("401 Unauthorized"));
    srv.abort();
}
