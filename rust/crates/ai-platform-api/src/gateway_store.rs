//! Action Gateway policy enforcement, approvals & executor registry.

use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;

use crate::crypto::{next_id, now_iso_utc};
use crate::gateway_catalog::{
    role_allows_tier, tool_allowed_roles, tool_tier, validate_parameters,
};
use crate::gateway_io::{build_and_append_audit, load_state, persist_approvals, AuditEvent};

pub type ExecutorFn = Box<dyn Fn(&str, &str, &Value) -> Value + Send + Sync>;

pub struct ActionGatewayStore {
    pub(crate) state_dir: Option<PathBuf>,
    pub(crate) approvals: BTreeMap<String, Value>,
    pub(crate) audit_logs: Vec<Value>,
    executors: BTreeMap<String, ExecutorFn>,
}

impl Default for ActionGatewayStore {
    fn default() -> Self {
        Self::new(None)
    }
}

impl ActionGatewayStore {
    pub fn new(state_dir: Option<PathBuf>) -> Self {
        let (approvals, audit_logs) = state_dir.as_deref().map(load_state).unwrap_or_default();
        Self {
            state_dir,
            approvals,
            audit_logs,
            executors: BTreeMap::new(),
        }
    }

    pub fn backend_name(&self) -> &'static str {
        if self.state_dir.is_some() {
            "rust-jsonl-durable"
        } else {
            "rust-memory"
        }
    }

    pub fn register_executor(&mut self, tool: &str, f: ExecutorFn) {
        self.executors.insert(tool.to_string(), f);
    }

    pub(crate) fn audit(&mut self, ev: AuditEvent<'_>) {
        let entry = build_and_append_audit(self.state_dir.as_deref(), ev);
        self.audit_logs.push(entry);
    }

    pub fn authorize_and_execute(
        &mut self,
        uid: &str,
        role: &str,
        scope: &str,
        sid: &str,
        tool: &str,
        params: &Value,
    ) -> Value {
        let corr = next_id("corr");
        let deny = |s: &mut Self, action: &'static str, msg: String| {
            s.audit(AuditEvent {
                scope,
                uid,
                sid,
                tool,
                action,
                params,
                status: "DENIED",
                summary: &msg,
                corr: &corr,
            });
            json!({ "allowed": false, "status": "DENIED", "reason": msg, "correlationId": corr })
        };
        let Some(tier) = tool_tier(tool) else {
            return deny(self, "EXECUTE", format!("Unknown tool: {tool}"));
        };
        if !role_allows_tier(role, tier) {
            return deny(
                self,
                "RBAC_CHECK",
                format!("Rol '{role}' için '{tool}' ({tier}) yetkisi yok."),
            );
        }
        if tool_allowed_roles(tool).is_some_and(|a| !a.contains(&role)) {
            return deny(
                self,
                "MODULE_RBAC_CHECK",
                format!("Modül RBAC engeli: '{role}' rolü '{tool}' aracını kullanamaz."),
            );
        }
        if let Some(err) = validate_parameters(params) {
            return deny(self, "POLICY_CHECK", err);
        }
        if tier == "APPROVAL_REQUIRED" {
            let apr_id = next_id("apr");
            let rec = json!({
                "id": apr_id, "scopeId": scope, "toolName": tool, "requestedBy": uid,
                "requestedRole": role, "parameters": params, "status": "PENDING_APPROVAL",
                "correlationId": corr, "createdAt": now_iso_utc(),
                "decidedAt": null, "decidedBy": null, "decisionNote": null,
            });
            self.approvals.insert(apr_id.clone(), rec.clone());
            if let Some(d) = &self.state_dir {
                persist_approvals(d, &self.approvals);
            }
            let sum = format!("Onay kaydı açıldı: {apr_id}");
            self.audit(AuditEvent {
                scope,
                uid,
                sid,
                tool,
                action: "QUEUE_APPROVAL",
                params,
                status: "PENDING",
                summary: &sum,
                corr: &corr,
            });
            return json!({ "allowed": true, "status": "PENDING_APPROVAL", "approval": rec, "correlationId": corr });
        }
        if let Some(exec) = self.executors.get(tool) {
            let res = exec(scope, uid, params);
            let sum = format!("{tier} aracı yürütüldü");
            self.audit(AuditEvent {
                scope,
                uid,
                sid,
                tool,
                action: "EXECUTE",
                params,
                status: "NOT_REQUIRED",
                summary: &sum,
                corr: &corr,
            });
            return json!({ "allowed": true, "status": "EXECUTED", "executed": true, "tier": tier, "scopeId": scope, "result": res, "correlationId": corr });
        }
        let sum = format!("{tier} aracı yetkilendirildi (executor yok)");
        self.audit(AuditEvent {
            scope,
            uid,
            sid,
            tool,
            action: "AUTHORIZE",
            params,
            status: "NOT_REQUIRED",
            summary: &sum,
            corr: &corr,
        });
        json!({ "allowed": true, "status": "AUTHORIZED", "executed": false, "tier": tier, "scopeId": scope, "correlationId": corr })
    }
}
