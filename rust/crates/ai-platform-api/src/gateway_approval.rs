//! Approval decision, separation-of-duties & listing helpers for ActionGatewayStore.

use serde_json::{json, Value};

use crate::crypto::now_iso_utc;
use crate::gateway_catalog::{role_allows_tier, tool_allowed_roles};
use crate::gateway_io::{persist_approvals, AuditEvent};
use crate::gateway_store::ActionGatewayStore;

impl ActionGatewayStore {
    pub fn decide_approval(
        &mut self,
        id: &str,
        decision: &str,
        actor_id: &str,
        actor_role: &str,
        scope: &str,
        note: Option<&str>,
    ) -> Result<Value, (u16, String)> {
        if !role_allows_tier(actor_role, "APPROVAL_REQUIRED") {
            return Err((
                403,
                format!("Rol '{actor_role}' onay karar yetkisine sahip değil."),
            ));
        }
        let rec = self
            .approvals
            .get(id)
            .cloned()
            .ok_or_else(|| (404, format!("Approval not found: {id}")))?;
        let rec_scope = rec["scopeId"].as_str().unwrap_or("");
        if rec_scope != scope {
            return Err((
                403,
                format!("Kapsam ihlali: onay kaydı '{scope}' kapsamına ait değil."),
            ));
        }
        let tool = rec["toolName"].as_str().unwrap_or("");
        if tool_allowed_roles(tool).is_some_and(|a| !a.contains(&actor_role)) {
            return Err((
                403,
                format!("Rol '{actor_role}' '{tool}' onayını imzalayamaz."),
            ));
        }
        if decision == "APPROVED"
            && actor_role != "admin"
            && rec["requestedBy"].as_str() == Some(actor_id)
        {
            return Err((
                403,
                "Görevler ayrılığı ihlali: talep eden kullanıcı kendi onayını imzalayamaz.".into(),
            ));
        }
        if rec["status"].as_str() != Some("PENDING_APPROVAL") {
            return Ok(rec);
        }
        let mut updated = rec.clone();
        updated["status"] = json!(decision);
        updated["executed"] = json!(false);
        updated["executionStatus"] = json!(if decision == "APPROVED" {
            "APPROVED_PENDING_EXECUTION"
        } else {
            "REJECTED"
        });
        updated["decidedBy"] = json!(actor_id);
        updated["decidedAt"] = json!(now_iso_utc());
        updated["decisionNote"] = json!(note);
        self.approvals.insert(id.to_string(), updated.clone());
        if let Some(d) = &self.state_dir {
            persist_approvals(d, &self.approvals);
        }
        let action = format!("APPROVAL_{decision}");
        let sum = format!("Onay kararı: {decision}");
        self.audit(AuditEvent {
            scope: rec_scope,
            uid: actor_id,
            sid: "gateway",
            tool,
            action: &action,
            params: &rec["parameters"],
            status: decision,
            summary: &sum,
            corr: rec["correlationId"].as_str().unwrap_or(""),
        });
        Ok(updated)
    }

    pub fn list_approvals(&self, scope: &str) -> Vec<Value> {
        self.approvals
            .values()
            .filter(|r| r["scopeId"].as_str() == Some(scope))
            .cloned()
            .collect()
    }

    pub fn list_audit_logs(&self, scope: &str, limit: usize) -> Vec<Value> {
        self.audit_logs
            .iter()
            .rev()
            .filter(|r| r["scopeId"].as_str() == Some(scope))
            .take(limit)
            .cloned()
            .collect()
    }
}
