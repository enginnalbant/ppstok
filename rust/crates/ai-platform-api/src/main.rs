//! Binary entrypoint for Rust AI Platform API (Auth, Gateway, RAG, Learning, Reports, Eval).

use ai_platform_api::routes::build_router;
use ai_platform_api::AiPlatformState;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};

#[tokio::main]
async fn main() {
    let secret = std::env::var("AI_SERVICE_AUTH_SECRET").unwrap_or_default();
    let dir = std::env::var("AI_STATE_DIR")
        .ok()
        .filter(|s| !s.is_empty())
        .map(PathBuf::from);
    let bind = std::env::var("AI_PLATFORM_BIND").unwrap_or_else(|_| "0.0.0.0:8011".into());
    let shared = Arc::new(RwLock::new(AiPlatformState::new(secret, dir)));
    let listener = tokio::net::TcpListener::bind(&bind)
        .await
        .expect("bind ai-platform-api");
    axum::serve(listener, build_router(shared))
        .await
        .expect("serve ai-platform-api");
}
