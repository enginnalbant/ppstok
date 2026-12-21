//! Controlled AI memory, feedback staging & QLoRA JSONL export.

use serde_json::{json, Value};
use std::collections::BTreeMap;

use crate::crypto::{next_id, now_iso_utc};

#[derive(Default)]
pub struct LearningStore {
    memory: Vec<Value>,
    feedback: Vec<Value>,
    rules: BTreeMap<String, Value>,
    examples: Vec<Value>,
}

impl LearningStore {
    pub fn record_feedback(
        &mut self,
        msg_id: &str,
        decision: &str,
        reason: Option<&str>,
        user_id: &str,
        instruction: &str,
        output: &str,
    ) -> Value {
        let fb = json!({
            "id": next_id("fb"), "messageId": msg_id, "decision": decision,
            "reason": reason, "userId": user_id, "createdAt": now_iso_utc(),
        });
        self.feedback.insert(0, fb.clone());
        if (decision == "ACCEPTED" || decision == "CORRECTED")
            && !instruction.is_empty()
            && !output.is_empty()
        {
            self.examples.insert(
                0,
                json!({
                    "id": next_id("ex"), "datasetVersion": "v1", "domain": "GENERAL",
                    "instruction": instruction, "input": reason.unwrap_or(""),
                    "output": output, "isApproved": decision == "ACCEPTED",
                }),
            );
        }
        let mut candidate_rule = Value::Null;
        if let Some(r_txt) = reason.map(str::trim).filter(|s| !s.is_empty()) {
            if decision == "ACCEPTED" || decision == "CORRECTED" {
                let rid = next_id("rule");
                let code = format!("RULE_{:03}", self.rules.len() + 1);
                let rec = json!({
                    "id": rid, "ruleCode": code, "domain": "PROCUREMENT",
                    "ruleText": r_txt, "status": "CANDIDATE", "evidenceCount": 1,
                    "confidenceScore": 0.72, "createdAt": now_iso_utc(),
                });
                self.rules.insert(rid, rec.clone());
                candidate_rule = rec;
            }
        }
        json!({ "feedback": fb, "candidateRule": candidate_rule })
    }

    pub fn set_rule_status(
        &mut self,
        rule_id: &str,
        status: &str,
        actor: &str,
    ) -> Result<Value, String> {
        if !matches!(status, "CANDIDATE" | "APPROVED" | "REVOKED") {
            return Err("Invalid rule status".into());
        }
        let rule = self
            .rules
            .get_mut(rule_id)
            .ok_or_else(|| format!("Rule not found: {rule_id}"))?;
        rule["status"] = json!(status);
        rule["updatedBy"] = json!(actor);
        rule["updatedAt"] = json!(now_iso_utc());
        Ok(rule.clone())
    }

    pub fn delete_memory(&mut self, mem_id: &str) -> bool {
        let before = self.memory.len();
        self.memory.retain(|m| m["id"].as_str() != Some(mem_id));
        self.memory.len() < before
    }

    pub fn export_qlora_jsonl(&self) -> String {
        self.examples
            .iter()
            .filter(|e| e["isApproved"].as_bool() == Some(true))
            .map(|e| json!({ "instruction": e["instruction"], "input": e["input"], "output": e["output"] }).to_string())
            .collect::<Vec<_>>()
            .join("\n")
    }

    pub fn snapshot(&self) -> Value {
        let rules: Vec<Value> = self.rules.values().cloned().collect();
        let approved_texts: Vec<String> = rules
            .iter()
            .filter(|r| r["status"].as_str() == Some("APPROVED"))
            .filter_map(|r| r["ruleText"].as_str().map(ToString::to_string))
            .collect();
        json!({
            "memory": self.memory.iter().take(100).cloned().collect::<Vec<_>>(),
            "feedback": self.feedback.iter().take(100).cloned().collect::<Vec<_>>(),
            "rules": rules,
            "approvedRuleTexts": approved_texts,
            "trainingExamplesCount": self.examples.len(),
        })
    }
}
