//! Binary entrypoint for the Rust Knowledge Graph Service.

use graph_service::router::build_router;
use graph_service::store::GraphStore;
use std::sync::{Arc, RwLock};

#[tokio::main]
async fn main() {
    let db_path = std::env::var("GRAPH_DB_PATH")
        .unwrap_or_else(|_| "/data/ladybug/business_graph.lbug".into());
    let snap_path = std::env::var("GRAPH_SNAPSHOT_PATH")
        .unwrap_or_else(|_| "/data/ladybug/business_graph.snapshot.json".into());
    let bind = std::env::var("GRAPH_API_BIND").unwrap_or_else(|_| "0.0.0.0:8020".into());

    let shared = Arc::new(RwLock::new(GraphStore::open(db_path, snap_path)));
    let listener = tokio::net::TcpListener::bind(&bind)
        .await
        .expect("bind graph-service");
    axum::serve(listener, build_router(shared))
        .await
        .expect("serve graph-service");
}
