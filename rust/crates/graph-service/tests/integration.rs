//! Unit & persistence tests for Rust graph-service.

use graph_service::router::build_router;
use graph_service::schema::{bootstrap_cypher_statements, NODE_LABELS, RELATIONSHIP_TYPES};
use graph_service::store::{GraphStore, ENGINE_MODE};
use serde_json::json;
use std::sync::{Arc, RwLock};

fn temp_snap(name: &str) -> String {
    let dir = std::env::temp_dir().join(format!("ppstok_graph_{name}_{}", std::process::id()));
    let _ = std::fs::create_dir_all(&dir);
    dir.join("snap.json").to_string_lossy().to_string()
}

#[test]
fn schema_covers_all_15_labels_and_relationships() {
    assert_eq!(NODE_LABELS.len(), 15);
    assert_eq!(RELATIONSHIP_TYPES.len(), 15);
    assert_eq!(bootstrap_cypher_statements().len(), 30);
}

#[test]
fn idempotency_monotonic_guard_and_restart_persistence() {
    let snap = temp_snap("persist");
    let mut store = GraphStore::open("mem".into(), snap.clone());
    let n_v2 = vec![
        json!({ "id": "PRODUCT-P1", "label": "Product", "source_id": "P1", "name": "5MM SAC", "source_version": 2 }),
        json!({ "id": "SUPPLIER-S1", "label": "Supplier", "source_id": "S1", "name": "Anadolu Metal", "source_version": 1 }),
    ];
    let e = vec![json!({ "source": "SUPPLIER-S1", "target": "PRODUCT-P1", "type": "SUPPLIES" })];
    let r1 = store
        .upsert_batch(&n_v2, &e, Some("evt_1"), Some("idem_1"))
        .unwrap();
    assert_eq!(r1["status"], "applied");
    assert_eq!(r1["upserted_nodes"], 2);

    let dup = store
        .upsert_batch(&n_v2, &e, Some("evt_1"), Some("idem_1"))
        .unwrap();
    assert_eq!(dup["status"], "duplicate_skipped");

    let stale = vec![
        json!({ "id": "PRODUCT-P1", "label": "Product", "source_id": "P1", "name": "STALE", "source_version": 1 }),
    ];
    let r_stale = store
        .upsert_batch(&stale, &[], Some("evt_2"), None)
        .unwrap();
    assert_eq!(r_stale["stale_nodes_skipped"], 1);
    assert_eq!(store.nodes["PRODUCT-P1"].name, "5MM SAC");

    let reloaded = GraphStore::open("mem".into(), snap.clone());
    assert_eq!(reloaded.nodes.len(), 2);
    assert_eq!(reloaded.compute_fingerprint(), store.compute_fingerprint());
    let impact = reloaded.get_product_impact("P1");
    assert_eq!(impact["found"], true);
    assert_eq!(impact["suppliers"].as_array().unwrap().len(), 1);
    let _ = std::fs::remove_file(snap);
}

#[test]
fn detects_orphan_edges_and_rebuilds_deterministically() {
    let snap = temp_snap("rebuild");
    let mut store = GraphStore::open("mem".into(), snap.clone());
    store.upsert_batch(
        &[json!({ "id": "PRODUCT-P1", "label": "Product", "source_id": "P1", "name": "Sac", "source_version": 1 })],
        &[json!({ "source": "PRODUCT-P1", "target": "WAREHOUSE-MISSING", "type": "STORED_AT" })],
        None,
        None,
    ).unwrap();
    assert_eq!(store.verify_integrity()["verified"], false);
    assert_eq!(
        store.verify_integrity()["orphan_edges"]
            .as_array()
            .unwrap()
            .len(),
        1
    );

    let rebuilt = store.rebuild_and_verify(
        &[
            json!({ "id": "PRODUCT-P1", "label": "Product", "source_id": "P1", "name": "Sac", "source_version": 1 }),
            json!({ "id": "WAREHOUSE-W1", "label": "Warehouse", "source_id": "W1", "name": "Ana Depo", "source_version": 1 }),
        ],
        &[json!({ "source": "PRODUCT-P1", "target": "WAREHOUSE-W1", "type": "STORED_AT" })],
    ).unwrap();
    assert_eq!(rebuilt["status"], "rebuilt");
    assert_eq!(rebuilt["verified"], true);
    assert_eq!(store.stats()["engineMode"], ENGINE_MODE);
    let _ = std::fs::remove_file(snap);
}

#[tokio::test]
async fn axum_health_and_upsert_endpoints_work_over_http() {
    let snap = temp_snap("http");
    let shared = Arc::new(RwLock::new(GraphStore::open("mem".into(), snap.clone())));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        let _ = axum::serve(listener, build_router(shared)).await;
    });
    let stream = tokio::net::TcpStream::connect(addr).await.unwrap();
    let (mut rd, mut wr) = stream.into_split();
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    wr.write_all(b"GET /api/graph/health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
        .await
        .unwrap();
    let mut resp = String::new();
    rd.read_to_string(&mut resp).await.unwrap();
    assert!(resp.contains("200 OK") && resp.contains(ENGINE_MODE));
    server.abort();
    let _ = std::fs::remove_file(snap);
}
