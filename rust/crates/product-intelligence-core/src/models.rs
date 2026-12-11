//! Strict domain contracts for the Aurolis Product Intelligence Engine.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProductInput {
    pub product_id: String,
    pub product_name: String,
    pub description: Option<String>,
    pub sku: Option<String>,
    pub barcode: Option<String>,
    pub brand: Option<String>,
    pub manufacturer: Option<String>,
    pub existing_category: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractedAttribute {
    pub key: String,
    pub value: String,
    pub unit: Option<String>,
    pub confidence: f64,
    pub provenance: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractedExpression {
    pub text: String,
    pub semantic_type: String,
    pub canonical: String,
    pub confidence: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProductAnalysis {
    pub product_id: String,
    pub original_name: String,
    pub normalized_name: String,
    pub detected_language: String,
    pub product_identity: String,
    pub product_family: String,
    pub product_subtype: Option<String>,
    pub expressions: Vec<ExtractedExpression>,
    pub attributes: Vec<ExtractedAttribute>,
    pub unknown_terms: Vec<String>,
    pub has_context_conflict: bool,
    pub conflict_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfidenceBreakdown {
    pub overall: f64,
    pub identity: f64,
    pub category_match: f64,
    pub attribute_extraction: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DecisionAction {
    AutoApprovalEligible,
    Recommendation,
    HumanReviewRequired,
    Unclassified,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CategoryCandidateScore {
    pub category_id: String,
    pub category_name: String,
    pub category_path: Vec<String>,
    pub score: f64,
    pub matched_signals: Vec<String>,
    pub rejection_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClassificationResult {
    pub product_id: String,
    pub product_identity: String,
    pub product_family: String,
    pub product_subtype: Option<String>,
    pub proposed_category_id: Option<String>,
    pub proposed_category: Option<String>,
    pub category_path: Vec<String>,
    pub attributes: Vec<ExtractedAttribute>,
    pub confidence: ConfidenceBreakdown,
    pub decision: DecisionAction,
    pub requires_review: bool,
    pub conflict_detected: bool,
    pub evidence: Vec<String>,
    pub alternatives: Vec<CategoryCandidateScore>,
    pub model_version: String,
    pub rule_version: String,
    pub inference_tier: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CategoryLifecycleState {
    Discovered,
    Proposed,
    Validating,
    Approved,
    Active,
    Monitored,
    Rejected,
    MergePending,
    SplitPending,
    Archived,
    Restored,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CategoryNode {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub path: Vec<String>,
    pub description: String,
    pub lifecycle_state: CategoryLifecycleState,
    pub expected_identities: Vec<String>,
    pub expected_family: String,
    pub version: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicyConfig {
    pub auto_approve_min: f64,
    pub recommend_min: f64,
    pub review_min: f64,
    pub subtype_min_products: usize,
    pub new_category_min_products: usize,
    pub block_auto_on_conflict: bool,
    pub rule_version: String,
}

impl Default for PolicyConfig {
    fn default() -> Self {
        Self {
            auto_approve_min: 0.95,
            recommend_min: 0.80,
            review_min: 0.60,
            subtype_min_products: 5,
            new_category_min_products: 10,
            block_auto_on_conflict: true,
            rule_version: "pi-rules-v1.0.0".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum RelationType {
    IsA,
    BelongsTo,
    HasAttribute,
    HasStandard,
    MadeOf,
    HasVariant,
    RelatedTo,
    SynonymOf,
    ParentOf,
    CompatibleWith,
    Replaces,
    DerivedFrom,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeEdge {
    pub source_id: String,
    pub source_type: String,
    pub target_id: String,
    pub target_type: String,
    pub relation: RelationType,
    pub confidence: f64,
    pub provenance: String,
    pub validation_status: String,
    pub version: u32,
}
