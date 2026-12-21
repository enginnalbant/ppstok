//! Aurolis Product Intelligence Engine — Pure Rust Core Library.
//! Powers both the browser WASM bridge (`siparis-wasm`) and the self-hosted Axum API (`product-intelligence-api`).

pub mod classification;
pub mod discovery;
pub mod evaluation;
pub mod learning_graph;
pub mod models;
pub mod port_taxonomy;
pub mod semantic;
pub mod taxonomy_defaults;
pub mod terminology;
pub mod understanding;
pub mod understanding_dims;

#[cfg(test)]
mod tests;

pub use classification::classify_product;
pub use discovery::{detect_duplicate_categories, discover_product_families, rollback_categories};
pub use evaluation::{run_evaluation_benchmark, EvaluationReport, ScenarioCheckResult};
pub use learning_graph::{
    build_product_graph_edges, FeedbackEvent, KnowledgeStatus, LearningMemory,
};
pub use models::*;
pub use port_taxonomy::{classify_port_pilates_item, ConfidenceBand, PortTaxonomyClassification};
pub use terminology::default_taxonomy;
pub use understanding::analyze_product;
