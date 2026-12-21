//! File persistence helpers for Action Gateway approvals & append-only audit log.

use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::Path;

use crate::crypto::{next_id, now_iso_utc};

pub struct AuditEvent<'a> {
    pub scope: &'a str,
    pub uid: &'a str,
    pub sid: &'a str,
    pub tool: &'a str,
    pub action: &'a str,
    pub params: &'a Value,
    pub status: &'a str,
    pub summary: &'a str,
    pub corr: &'a str,
}

pub fn load_state(dir: &Path) -> (BTreeMap<String, Value>, Vec<Value>) {
    let approvals = fs::read_to_string(dir.join("approvals.json"))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    let mut audit_logs = Vec::new();
    if let Ok(raw) = fs::read_to_string(dir.join("audit.jsonl")) {
        for line in raw.lines().filter(|l| !l.trim().is_empty()) {
            if let Ok(entry) = serde_json::from_str::<Value>(line) {
                audit_logs.push(entry);
            }
        }
    }
    (approvals, audit_logs)
}

pub fn persist_approvals(dir: &Path, approvals: &BTreeMap<String, Value>) {
    let _ = fs::create_dir_all(dir);
    if let Ok(txt) = serde_json::to_string(approvals) {
        let tmp = dir.join("approvals.tmp");
        if fs::write(&tmp, txt).is_ok() {
            let _ = fs::rename(tmp, dir.join("approvals.json"));
        }
    }
}

pub fn build_and_append_audit(dir: Option<&Path>, ev: AuditEvent<'_>) -> Value {
    let entry = json!({
        "id": next_id("aud"),
        "scopeId": ev.scope,
        "userId": ev.uid,
        "sessionId": ev.sid,
        "toolName": ev.tool,
        "action": ev.action,
        "parameters": ev.params,
        "approvalStatus": ev.status,
        "summary": ev.summary,
        "correlationId": ev.corr,
        "occurredAt": now_iso_utc(),
        "immutable": true,
    });
    if let Some(d) = dir {
        let _ = fs::create_dir_all(d);
        if let Ok(mut f) = OpenOptions::new()
            .create(true)
            .append(true)
            .open(d.join("audit.jsonl"))
        {
            let _ = writeln!(f, "{entry}");
        }
    }
    entry
}
