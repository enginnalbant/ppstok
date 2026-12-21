//! Shared state & library exports for Rust AI Platform API.

pub mod analytics;
pub mod auth;
pub mod crypto;
pub mod eval;
pub mod gateway_approval;
pub mod gateway_catalog;
pub mod gateway_io;
pub mod gateway_store;
pub mod learning;
pub mod rag_chunker;
pub mod rag_store;
pub mod routes;
pub mod routes_gw_rag;
pub mod routes_ops;

use std::path::PathBuf;
use std::sync::{Arc, RwLock};

use eval::EvaluationStore;
use gateway_store::ActionGatewayStore;
use learning::LearningStore;
use rag_store::RagDocumentStore;

pub struct AiPlatformState {
    pub auth_secret: String,
    pub gateway: ActionGatewayStore,
    pub rag: RagDocumentStore,
    pub learning: LearningStore,
    pub eval: EvaluationStore,
}

impl AiPlatformState {
    pub fn new(auth_secret: String, state_dir: Option<PathBuf>) -> Self {
        Self {
            auth_secret,
            gateway: ActionGatewayStore::new(state_dir),
            rag: RagDocumentStore::default(),
            learning: LearningStore::default(),
            eval: EvaluationStore::default(),
        }
    }
}

pub type SharedAiState = Arc<RwLock<AiPlatformState>>;
