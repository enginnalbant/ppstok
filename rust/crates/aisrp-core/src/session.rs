//! Unified scan session state machine with monotonic sequence guard, event_id idempotency,
//! and duplicate policies (quantity_accumulation, unique_product, serialized_item).

use crate::models::{
    DuplicatePolicy, ProductResolutionResult, RecognitionEvent, ResolutionStatus, ScanSession,
    ScanSessionItem, ScanSessionMode, ScanSessionState,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum EventOutcome {
    Accepted,
    DuplicateEventId,
    StaleSequence,
    DuplicatePolicyBlocked,
    SessionCompleted,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionProcessResult {
    pub outcome: EventOutcome,
    pub session_state: ScanSessionState,
    pub item: Option<ScanSessionItem>,
    pub message: String,
}

pub struct ScanSessionEngine;

fn res_of(
    outcome: EventOutcome,
    st: &ScanSessionState,
    item: Option<ScanSessionItem>,
    msg: &str,
) -> SessionProcessResult {
    SessionProcessResult {
        outcome,
        session_state: st.clone(),
        item,
        message: msg.into(),
    }
}

fn push_or_inc(
    s: &mut ScanSession,
    idx: Option<usize>,
    ev: &RecognitionEvent,
    res: &ProductResolutionResult,
    unit: &str,
    sn: Option<&str>,
) -> ScanSessionItem {
    if let Some(i) = idx {
        let it = &mut s.items[i];
        it.quantity += 1.0;
        it.last_event_id = ev.event_id.clone();
        if let Some(serial) = sn {
            it.serial_numbers.push(serial.into());
        }
        if ev.batch_number.is_some() {
            it.batch_number = ev.batch_number.clone();
        }
        if ev.expiration_date.is_some() {
            it.expiration_date = ev.expiration_date.clone();
        }
        return it.clone();
    }
    let it = ScanSessionItem {
        id: format!("item-{:04}", s.items.len() + 1),
        product_id: res.matched_product_id.clone(),
        product_code: res.matched_product_code.clone().unwrap_or_default(),
        product_name: res.matched_product_name.clone().unwrap_or_default(),
        quantity: 1.0,
        unit: unit.into(),
        serial_numbers: sn.map_or_else(Vec::new, |v| vec![v.into()]),
        batch_number: ev.batch_number.clone(),
        expiration_date: ev.expiration_date.clone(),
        resolution_status: res.status.clone(),
        confidence: res.confidence,
        last_event_id: ev.event_id.clone(),
        match_explanation: res.explanation.clone(),
    };
    s.items.push(it.clone());
    it
}

impl ScanSessionEngine {
    pub fn create_session(
        id: String,
        tenant_id: String,
        mode: ScanSessionMode,
        duplicate_policy: DuplicatePolicy,
    ) -> ScanSession {
        ScanSession {
            id,
            tenant_id,
            mode,
            state: ScanSessionState::Active,
            duplicate_policy,
            last_sequence: 0,
            processed_event_ids: Vec::new(),
            events: Vec::new(),
            items: Vec::new(),
            last_resolution: None,
            draft_operation_type: None,
            completed: false,
        }
    }

    pub fn apply_event(
        s: &mut ScanSession,
        ev: RecognitionEvent,
        res: ProductResolutionResult,
        unit: &str,
    ) -> SessionProcessResult {
        if s.completed || s.state == ScanSessionState::Completed {
            return res_of(EventOutcome::SessionCompleted, &s.state, None, "Completed");
        }
        if s.processed_event_ids.iter().any(|id| id == &ev.event_id) {
            return res_of(
                EventOutcome::DuplicateEventId,
                &s.state,
                None,
                "Duplicate event_id",
            );
        }
        if ev.sequence <= s.last_sequence {
            return res_of(
                EventOutcome::StaleSequence,
                &s.state,
                None,
                "Stale sequence",
            );
        }
        s.last_sequence = ev.sequence;
        s.processed_event_ids.push(ev.event_id.clone());
        s.events.push(ev.clone());
        s.last_resolution = Some(res.clone());
        if !matches!(
            res.status,
            ResolutionStatus::ExactMatch | ResolutionStatus::ProbableMatch
        ) {
            s.state = ScanSessionState::Unresolved;
            return res_of(EventOutcome::Accepted, &s.state, None, &res.explanation);
        }
        let ex = s
            .items
            .iter()
            .position(|it| it.product_id == res.matched_product_id);
        let item = match s.duplicate_policy {
            DuplicatePolicy::QuantityAccumulation => push_or_inc(s, ex, &ev, &res, unit, None),
            DuplicatePolicy::UniqueProduct => {
                if ex.is_some() {
                    s.state = ScanSessionState::Review;
                    return res_of(
                        EventOutcome::DuplicatePolicyBlocked,
                        &s.state,
                        None,
                        "Unique blocked",
                    );
                }
                push_or_inc(s, None, &ev, &res, unit, None)
            }
            DuplicatePolicy::SerializedItem => {
                let sn = ev
                    .serial_number
                    .as_deref()
                    .map(str::trim)
                    .filter(|x| !x.is_empty());
                let dup = sn.is_some_and(|v| {
                    s.items
                        .iter()
                        .any(|i| i.serial_numbers.iter().any(|x| x == v))
                });
                if sn.is_none() || dup {
                    s.state = ScanSessionState::Review;
                    return res_of(
                        EventOutcome::DuplicatePolicyBlocked,
                        &s.state,
                        None,
                        "Invalid/dup serial",
                    );
                }
                push_or_inc(s, ex, &ev, &res, unit, sn)
            }
        };
        s.state = ScanSessionState::Matched;
        res_of(EventOutcome::Accepted, &s.state, Some(item), "Matched")
    }

    pub fn upsert_item(s: &mut ScanSession, item: ScanSessionItem) -> Result<(), String> {
        if s.completed || item.quantity <= 0.0 {
            return Err("Session completed or non-positive quantity".into());
        }
        if let Some(ex) = s.items.iter_mut().find(|i| i.id == item.id) {
            *ex = item;
        } else {
            s.items.push(item);
        }
        s.state = ScanSessionState::ReadyForOperation;
        Ok(())
    }

    pub fn complete_session(s: &mut ScanSession, op: &str) -> Result<(), String> {
        let up = op.trim().to_uppercase();
        if s.completed || !matches!(up.as_str(), "RECEIVE" | "ISSUE" | "ADJUST" | "TRANSFER") {
            return Err("Session already completed or unsupported operation".into());
        }
        s.draft_operation_type = Some(up);
        s.state = ScanSessionState::Completed;
        s.completed = true;
        Ok(())
    }
}
