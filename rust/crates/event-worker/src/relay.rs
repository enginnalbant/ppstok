//! Crash-safe checkpointed Outbox Relay & DLQ ledger.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};

use crate::envelope::{normalize_outbox_envelope, OutboxEnvelope};
use crate::stock_transition::{
    evaluate_stock_projection_transition, StockProjectionState, TransitionOutcome,
};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct RelayCheckpoint {
    pub last_occurred_at: Option<String>,
    pub last_event_id: Option<String>,
    pub total_inserted: usize,
    pub total_duplicates: usize,
    pub total_dlq_routed: usize,
}

#[derive(Debug, Default)]
pub struct InMemoryOutboxRelay {
    pub checkpoint: RelayCheckpoint,
    pub seen_idempotency_keys: BTreeSet<String>,
    pub queue: Vec<OutboxEnvelope>,
    pub dlq: Vec<Value>,
    pub projections: BTreeMap<(String, String), StockProjectionState>,
}

impl InMemoryOutboxRelay {
    pub fn ingest_batch(&mut self, docs: &[Value]) -> Value {
        let (mut inserted, mut duplicates, mut dlq_routed) = (0usize, 0usize, 0usize);
        for doc in docs {
            match normalize_outbox_envelope(doc) {
                Ok(env) => {
                    if !self
                        .seen_idempotency_keys
                        .insert(env.idempotency_key.clone())
                    {
                        duplicates += 1;
                        continue;
                    }
                    let key = (
                        env.payload
                            .get("inventoryScopeId")
                            .and_then(Value::as_str)
                            .unwrap_or("default")
                            .to_string(),
                        env.payload
                            .get("partId")
                            .or_else(|| env.payload.get("productCode"))
                            .and_then(Value::as_str)
                            .unwrap_or(&env.aggregate_id)
                            .to_string(),
                    );
                    if let Ok(TransitionOutcome::Applied(next)) =
                        evaluate_stock_projection_transition(self.projections.get(&key), &env)
                    {
                        self.projections.insert(key, next);
                    }
                    self.checkpoint.last_occurred_at = Some(env.occurred_at.clone());
                    self.checkpoint.last_event_id = Some(env.event_id.clone());
                    self.queue.push(env);
                    inserted += 1;
                }
                Err(err) => {
                    self.dlq.push(
                        json!({ "category": "PERMANENT_VALIDATION", "error": err.0, "raw": doc }),
                    );
                    dlq_routed += 1;
                    self.checkpoint.last_event_id = doc
                        .get("eventId")
                        .or_else(|| doc.get("event_id"))
                        .and_then(Value::as_str)
                        .map(ToString::to_string);
                }
            }
        }
        self.checkpoint.total_inserted += inserted;
        self.checkpoint.total_duplicates += duplicates;
        self.checkpoint.total_dlq_routed += dlq_routed;
        json!({ "inserted": inserted, "duplicates": duplicates, "dlq_routed": dlq_routed, "checkpoint": self.checkpoint })
    }
}
