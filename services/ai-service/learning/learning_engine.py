"""Controlled AI Memory, Feedback & QLoRA Dataset Builder (Phase 11 — Guide §10)."""
from __future__ import annotations

import json
import threading
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any


@dataclass
class LearningStore:
    _lock: threading.RLock = field(default_factory=threading.RLock)
    _memory: list[dict[str, Any]] = field(default_factory=list)
    _feedback: list[dict[str, Any]] = field(default_factory=list)
    _rules: dict[str, dict[str, Any]] = field(default_factory=dict)
    _examples: list[dict[str, Any]] = field(default_factory=list)

    def record_feedback(self, *, message_id: str, decision: str, reason: str | None, user_id: str, instruction: str = "", output: str = "") -> dict[str, Any]:
        fb = {
            "id": f"fb_{uuid.uuid4().hex[:10]}",
            "messageId": message_id,
            "decision": decision,
            "reason": reason,
            "userId": user_id,
            "createdAt": datetime.now(timezone.utc).isoformat(),
        }
        candidate_rule = None
        with self._lock:
            self._feedback.insert(0, fb)
            if decision in ("ACCEPTED", "CORRECTED") and instruction and output:
                self._examples.insert(0, {
                    "id": f"ex_{uuid.uuid4().hex[:8]}",
                    "datasetVersion": "v1",
                    "domain": "GENERAL",
                    "instruction": instruction,
                    "input": reason or "",
                    "output": output,
                    "isApproved": decision == "ACCEPTED",
                })
            if reason and decision in ("CORRECTED", "ACCEPTED"):
                rule_id = f"rule_{uuid.uuid4().hex[:8]}"
                candidate_rule = {
                    "id": rule_id,
                    "ruleCode": f"RULE_{len(self._rules) + 1:03d}",
                    "domain": "PROCUREMENT",
                    "ruleText": reason.strip(),
                    "status": "CANDIDATE",
                    "evidenceCount": 1,
                    "confidenceScore": 0.72,
                    "createdAt": datetime.now(timezone.utc).isoformat(),
                }
                self._rules[rule_id] = candidate_rule
        return {"feedback": fb, "candidateRule": candidate_rule}

    def add_memory(self, *, user_id: str, layer: str, category: str, summary: str, is_verified: bool = False) -> dict[str, Any]:
        entry = {
            "id": f"mem_{uuid.uuid4().hex[:10]}",
            "userId": user_id,
            "memoryLayer": layer,
            "category": category,
            "summary": summary,
            "isVerified": is_verified,
            "isActive": True,
            "createdAt": datetime.now(timezone.utc).isoformat(),
        }
        with self._lock:
            self._memory.insert(0, entry)
        return entry

    def set_rule_status(self, rule_id: str, status: str, actor: str) -> dict[str, Any]:
        if status not in ("CANDIDATE", "APPROVED", "REVOKED"):
            raise ValueError("Invalid rule status")
        with self._lock:
            rule = self._rules.get(rule_id)
            if not rule:
                raise KeyError(f"Rule not found: {rule_id}")
            rule["status"] = status
            rule["updatedBy"] = actor
            rule["updatedAt"] = datetime.now(timezone.utc).isoformat()
            return rule

    def delete_memory(self, mem_id: str) -> bool:
        with self._lock:
            before = len(self._memory)
            self._memory = [m for m in self._memory if m["id"] != mem_id]
            return len(self._memory) < before

    def export_qlora_jsonl(self) -> str:
        with self._lock:
            approved = [e for e in self._examples if e.get("isApproved")]
            return "\n".join(json.dumps({"instruction": e["instruction"], "input": e["input"], "output": e["output"]}, ensure_ascii=False) for e in approved)

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            rules = list(self._rules.values())
            return {
                "memory": self._memory[:100],
                "feedback": self._feedback[:100],
                "rules": rules,
                "approvedRuleTexts": [r["ruleText"] for r in rules if r["status"] == "APPROVED"],
                "trainingExamplesCount": len(self._examples),
            }


learning_store = LearningStore()
