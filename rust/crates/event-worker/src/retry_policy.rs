//! Exponential Backoff & Dead-Letter Queue failure classification.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FailureDecision {
    pub next_status: String,
    pub failure_category: String,
    pub backoff_seconds: Option<f64>,
    pub next_attempt_epoch_secs: Option<u64>,
}

pub fn compute_backoff_seconds(attempt_count: u32, base_seconds: f64, max_seconds: f64) -> f64 {
    let exp = attempt_count.saturating_sub(1).min(30);
    let delay = base_seconds * 2f64.powi(exp as i32);
    delay.max(base_seconds).min(max_seconds)
}

pub fn classify_failure(
    is_permanent: bool,
    attempt_count: u32,
    max_attempts: u32,
    now_epoch_secs: u64,
    base_seconds: f64,
    max_seconds: f64,
) -> FailureDecision {
    if is_permanent {
        return FailureDecision {
            next_status: "DEAD_LETTER".into(),
            failure_category: "PERMANENT_VALIDATION".into(),
            backoff_seconds: None,
            next_attempt_epoch_secs: None,
        };
    }
    if attempt_count >= max_attempts {
        return FailureDecision {
            next_status: "DEAD_LETTER".into(),
            failure_category: "RETRY_EXHAUSTED".into(),
            backoff_seconds: None,
            next_attempt_epoch_secs: None,
        };
    }
    let delay = compute_backoff_seconds(attempt_count, base_seconds, max_seconds);
    FailureDecision {
        next_status: "FAILED".into(),
        failure_category: "TRANSIENT_RETRY".into(),
        backoff_seconds: Some(delay),
        next_attempt_epoch_secs: Some(now_epoch_secs + delay.ceil() as u64),
    }
}
