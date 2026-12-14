//! Continuous learning feedback ingestion, deduplication, verified alias promotion,
//! transactional outbox worker, and AI model registry with rollback support.

use crate::models::{FeedbackRecord, ModelRegistryEntry, OutboxJob, VerificationStatus};
use crate::normalize_text;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeedbackIngestResult {
    pub accepted: bool,
    pub deduplicated: bool,
    pub promoted_alias: Option<String>,
    pub total_feedback: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutboxBatchSummary {
    pub processed: usize,
    pub completed: usize,
    pub retried: usize,
    pub dead_lettered: usize,
}

#[derive(Debug, Clone, Default)]
pub struct LearningEngine {
    pub feedback: Vec<FeedbackRecord>,
    pub seen_dedup_keys: HashSet<String>,
    pub verified_aliases: Vec<(String, String, String)>,
    pub models: Vec<ModelRegistryEntry>,
}

impl LearningEngine {
    pub fn bootstrap_default_models() -> Self {
        let mut engine = Self::default();
        engine.register_model(ModelRegistryEntry {
            id: "mdl-barcode-v1".into(),
            name: "gs1-mod10-validator".into(),
            version: "1.0.0".into(),
            runtime: "rust_native".into(),
            task: "barcode".into(),
            status: "active".into(),
            active: true,
            rollback_version: None,
            updated_at: "2026-12-14T00:00:00Z".into(),
        });
        engine.register_model(ModelRegistryEntry {
            id: "mdl-rerank-v2".into(),
            name: "aisrp-hybrid-reranker".into(),
            version: "2.1.0".into(),
            runtime: "rust_native".into(),
            task: "reranker".into(),
            status: "active".into(),
            active: true,
            rollback_version: Some("2.0.0".into()),
            updated_at: "2026-12-14T00:00:00Z".into(),
        });
        engine
    }

    pub fn record_feedback(&mut self, record: FeedbackRecord) -> FeedbackIngestResult {
        let dedup_key = format!(
            "{}|{}|{}|{}",
            record.tenant_id,
            normalize_text(&record.original_input),
            record.selected_product_id.as_deref().unwrap_or(""),
            record
                .added_alias
                .as_deref()
                .map(normalize_text)
                .unwrap_or_default()
        );
        if !self.seen_dedup_keys.insert(dedup_key) {
            return FeedbackIngestResult {
                accepted: false,
                deduplicated: true,
                promoted_alias: None,
                total_feedback: self.feedback.len(),
            };
        }

        let mut promoted_alias = None;
        if record.verification_status == VerificationStatus::Verified {
            if let (Some(pid), Some(alias)) = (&record.selected_product_id, &record.added_alias) {
                let norm = normalize_text(alias);
                if !norm.is_empty() {
                    let tuple = (record.tenant_id.clone(), pid.clone(), norm.clone());
                    if !self.verified_aliases.contains(&tuple) {
                        self.verified_aliases.push(tuple);
                    }
                    promoted_alias = Some(norm);
                }
            }
        }
        self.feedback.push(record);
        FeedbackIngestResult {
            accepted: true,
            deduplicated: false,
            promoted_alias,
            total_feedback: self.feedback.len(),
        }
    }

    pub fn register_model(&mut self, entry: ModelRegistryEntry) {
        if let Some(existing) = self.models.iter_mut().find(|m| m.id == entry.id) {
            *existing = entry;
        } else {
            self.models.push(entry);
        }
    }

    pub fn rollback_model(&mut self, model_id: &str) -> Result<ModelRegistryEntry, String> {
        let entry = self
            .models
            .iter_mut()
            .find(|m| m.id == model_id)
            .ok_or_else(|| format!("Model {} not found", model_id))?;
        let target = entry
            .rollback_version
            .clone()
            .ok_or_else(|| format!("Model {} has no rollback_version configured", model_id))?;
        let prev = entry.version.clone();
        entry.version = target;
        entry.rollback_version = Some(prev);
        entry.status = "rolled_back".into();
        entry.active = true;
        Ok(entry.clone())
    }
}

#[derive(Debug, Clone, Default)]
pub struct SyncOutboxWorker {
    pub jobs: Vec<OutboxJob>,
    pub max_retries: u32,
}

impl SyncOutboxWorker {
    pub fn new(max_retries: u32) -> Self {
        Self {
            jobs: Vec::new(),
            max_retries: max_retries.max(1),
        }
    }

    pub fn enqueue(&mut self, job: OutboxJob) -> bool {
        if self
            .jobs
            .iter()
            .any(|j| j.idempotency_key == job.idempotency_key)
        {
            return false;
        }
        self.jobs.push(job);
        true
    }

    pub fn process_pending<F>(&mut self, mut handler: F) -> OutboxBatchSummary
    where
        F: FnMut(&OutboxJob) -> Result<(), String>,
    {
        let mut summary = OutboxBatchSummary {
            processed: 0,
            completed: 0,
            retried: 0,
            dead_lettered: 0,
        };
        for job in &mut self.jobs {
            if job.status != "pending" && job.status != "failed" {
                continue;
            }
            summary.processed += 1;
            match handler(job) {
                Ok(()) => {
                    job.status = "completed".into();
                    job.last_error = None;
                    summary.completed += 1;
                }
                Err(err) => {
                    job.retries += 1;
                    job.last_error = Some(err);
                    if job.retries >= self.max_retries {
                        job.status = "dead_letter".into();
                        summary.dead_lettered += 1;
                    } else {
                        job.status = "failed".into();
                        summary.retried += 1;
                    }
                }
            }
        }
        summary
    }
}
