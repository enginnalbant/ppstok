//! Canonical event types, aggregates & data structs for Rust event-worker.

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const SUPPORTED_ENVELOPE_VERSIONS: &[i64] = &[1];

pub const SUPPORTED_EVENT_TYPES: &[&str] = &[
    "StockReceived",
    "StockIssued",
    "StockTransferred",
    "StockAdjusted",
    "StockReserved",
    "StockReleased",
    "PurchaseRequestCreated",
    "SupplierQuoteReceived",
    "SupplierQuoteUpdated",
    "PurchaseOrderCreated",
    "PurchaseOrderApproved",
    "PurchaseOrderDelivered",
    "SubcontractOrderCreated",
    "SubcontractMaterialSent",
    "SubcontractMaterialReturned",
    "SubcontractOperationStarted",
    "SubcontractOperationCompleted",
    "AccountTransactionCreated",
    "InvoiceCreated",
    "PaymentRecorded",
    "PaymentReversed",
];

pub const SUPPORTED_AGGREGATE_TYPES: &[&str] = &[
    "Product",
    "StockItem",
    "StockMovement",
    "PurchaseRequest",
    "SupplierQuote",
    "PurchaseOrder",
    "SubcontractOrder",
    "CurrentAccount",
    "Invoice",
    "Payment",
];

pub const SUPPORTED_SOURCE_SYSTEMS: &[&str] = &["CORE_FIRESTORE", "CORE_POSTGRES"];

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PermanentEnvelopeError(pub String);

impl std::fmt::Display for PermanentEnvelopeError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutboxEnvelope {
    pub event_version: i64,
    pub event_id: String,
    pub event_type: String,
    pub aggregate_type: String,
    pub aggregate_id: String,
    pub source_system: String,
    pub source_version: i64,
    pub idempotency_key: String,
    pub correlation_id: String,
    pub actor: String,
    pub payload: Value,
    pub occurred_at: String,
    pub attempt_count: i64,
}
