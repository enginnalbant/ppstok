//! Serializable AISRP domain models for recognition, resolution, sessions, graph, and learning.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ResolutionStatus {
    ExactMatch,
    ProbableMatch,
    AmbiguousMatch,
    #[default]
    Unmatched,
    InvalidInput,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MatchStage {
    ExactIdentifier,
    ExactSkuMpn,
    AliasHistorical,
    TrigramFuzzy,
    SemanticVector,
    GraphContext,
    AiRerank,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DuplicatePolicy {
    QuantityAccumulation,
    UniqueProduct,
    SerializedItem,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ScanSessionMode {
    Single,
    Sequential,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ScanSessionState {
    Idle,
    Active,
    Paused,
    Matched,
    Unresolved,
    Review,
    ReadyForOperation,
    Completed,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum VerificationStatus {
    Pending,
    Verified,
    Rejected,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct RecognitionEvent {
    pub event_id: String,
    pub session_id: String,
    pub sequence: u64,
    pub source: String,
    pub raw_value: String,
    pub normalized_value: Option<String>,
    pub format: Option<String>,
    pub confidence: Option<f64>,
    pub timestamp: u64,
    pub serial_number: Option<String>,
    pub batch_number: Option<String>,
    pub expiration_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProductIdentifier {
    pub id: String,
    pub tenant_id: String,
    pub product_id: String,
    pub scheme: String,
    pub raw_value: String,
    pub canonical_value: String,
    pub source: String,
    pub verification_status: VerificationStatus,
    pub is_primary: bool,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResolutionCandidate {
    pub product_id: String,
    pub product_code: String,
    pub product_name: String,
    pub score: f64,
    pub match_stage: MatchStage,
    pub evidences: Vec<String>,
    pub matched_attributes: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ProductResolutionResult {
    pub event_id: String,
    pub status: ResolutionStatus,
    pub confidence: f64,
    pub matched_product_id: Option<String>,
    pub matched_product_code: Option<String>,
    pub matched_product_name: Option<String>,
    pub match_stage: Option<MatchStage>,
    pub competing_candidates: Vec<ResolutionCandidate>,
    pub evidences: Vec<String>,
    pub ai_used: bool,
    pub index_path: String,
    pub explanation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanSessionItem {
    pub id: String,
    pub product_id: Option<String>,
    pub product_code: String,
    pub product_name: String,
    pub quantity: f64,
    pub unit: String,
    pub serial_numbers: Vec<String>,
    pub batch_number: Option<String>,
    pub expiration_date: Option<String>,
    pub resolution_status: ResolutionStatus,
    pub confidence: f64,
    pub last_event_id: String,
    pub match_explanation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanSession {
    pub id: String,
    pub tenant_id: String,
    pub mode: ScanSessionMode,
    pub state: ScanSessionState,
    pub duplicate_policy: DuplicatePolicy,
    pub last_sequence: u64,
    pub processed_event_ids: Vec<String>,
    pub events: Vec<RecognitionEvent>,
    pub items: Vec<ScanSessionItem>,
    pub last_resolution: Option<ProductResolutionResult>,
    pub draft_operation_type: Option<String>,
    pub completed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeNode {
    pub id: String,
    pub tenant_id: String,
    pub node_type: String,
    pub entity_id: String,
    pub label: String,
    pub properties: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeEdge {
    pub id: String,
    pub tenant_id: String,
    pub from_node_id: String,
    pub relation_type: String,
    pub to_node_id: String,
    pub source: String,
    pub confidence: f64,
    pub verification_status: VerificationStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeedbackRecord {
    pub id: String,
    pub tenant_id: String,
    pub event_id: Option<String>,
    pub original_input: String,
    pub recognition_output: String,
    pub candidate_product_ids: Vec<String>,
    pub selected_product_id: Option<String>,
    pub added_alias: Option<String>,
    pub verification_status: VerificationStatus,
    pub model_version: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelRegistryEntry {
    pub id: String,
    pub name: String,
    pub version: String,
    pub runtime: String,
    pub task: String,
    pub status: String,
    pub active: bool,
    pub rollback_version: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutboxJob {
    pub id: String,
    pub tenant_id: String,
    pub aggregate_id: String,
    pub event_type: String,
    pub payload: serde_json::Value,
    pub idempotency_key: String,
    pub status: String,
    pub retries: u32,
    pub last_error: Option<String>,
}
