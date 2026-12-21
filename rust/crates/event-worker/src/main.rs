//! Binary entrypoint for Rust event-worker health & relay API.

use event_worker::build_router;
use event_worker::relay::InMemoryOutboxRelay;
use std::sync::{Arc, RwLock};

#[tokio::main]
async fn main() {
    let bind = std::env::var("EVENT_WORKER_BIND").unwrap_or_else(|_| "0.0.0.0:8030".into());
    let shared = Arc::new(RwLock::new(InMemoryOutboxRelay::default()));
    let listener = tokio::net::TcpListener::bind(&bind)
        .await
        .expect("bind event-worker");
    axum::serve(listener, build_router(shared))
        .await
        .expect("serve event-worker");
}
