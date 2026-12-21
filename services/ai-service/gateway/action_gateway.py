"""AI Action Gateway — Identity, RBAC, Policy Limits, Persistent Approvals & Audit."""
from __future__ import annotations

import os
import threading
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Literal

from gateway.catalog import (
    GatewayLimits,
    ROLE_PERMISSIONS,
    RoleName,
    TOOL_CATALOG,
    TOOL_ROLE_RESTRICTIONS,
    ToolTier,
    validate_gateway_parameters,
)
from gateway.persistence import GatewayRepository, create_gateway_repository

__all__ = [
    "ActionGatewayStore", "GatewayLimits", "ROLE_PERMISSIONS", "RoleName",
    "TOOL_CATALOG", "TOOL_ROLE_RESTRICTIONS", "ToolTier", "gateway_store",
]


def _default_repository() -> GatewayRepository:
    return create_gateway_repository(
        database_url=os.getenv("AI_DATABASE_URL", ""),
        sqlite_path=os.getenv("GATEWAY_SQLITE_PATH", "/tmp/siparis_ai_gateway.db"),
    )


@dataclass
class ActionGatewayStore:
    limits: GatewayLimits = field(default_factory=GatewayLimits)
    repository: GatewayRepository = field(default_factory=_default_repository)
    executor_registry: dict[str, Any] = field(default_factory=dict)
    _lock: threading.RLock = field(default_factory=threading.RLock)

    @property
    def persistence_backend(self) -> str:
        return self.repository.backend_name

    def register_executor(self, tool_name: str, handler: Any) -> None:
        self.executor_registry[tool_name] = handler

    def authorize_and_execute(
        self, *, user_id: str, role: RoleName, session_id: str, tool_name: str,
        parameters: dict[str, Any], scope_id: str = "default", correlation_id: str | None = None,
    ) -> dict[str, Any]:
        clean_scope = (scope_id or "default").strip() or "default"
        corr_id = correlation_id or f"corr_{uuid.uuid4().hex[:10]}"
        tier = TOOL_CATALOG.get(tool_name)
        if not tier:
            self._append_audit(clean_scope, user_id, session_id, tool_name, "EXECUTE", parameters, "DENIED", "Tanımsız araç reddedildi", corr_id)
            return {"allowed": False, "status": "DENIED", "reason": f"Unknown tool: {tool_name}", "correlationId": corr_id}
        if tier not in ROLE_PERMISSIONS.get(role, set()):
            reason = f"Rol '{role}' için '{tool_name}' ({tier}) yetkisi yok."
            self._append_audit(clean_scope, user_id, session_id, tool_name, "RBAC_CHECK", parameters, "DENIED", reason, corr_id)
            return {"allowed": False, "status": "DENIED", "reason": reason, "correlationId": corr_id}
        restricted = TOOL_ROLE_RESTRICTIONS.get(tool_name)
        if restricted is not None and role not in restricted:
            reason = f"Modül RBAC engeli: '{role}' rolü '{tool_name}' aracını kullanamaz."
            self._append_audit(clean_scope, user_id, session_id, tool_name, "MODULE_RBAC_CHECK", parameters, "DENIED", reason, corr_id)
            return {"allowed": False, "status": "DENIED", "reason": reason, "correlationId": corr_id}
        limit_err = validate_gateway_parameters(parameters, self.limits)
        if limit_err:
            self._append_audit(clean_scope, user_id, session_id, tool_name, "POLICY_CHECK", parameters, "DENIED", limit_err, corr_id)
            return {"allowed": False, "status": "DENIED", "reason": limit_err, "correlationId": corr_id}
        if tier == "APPROVAL_REQUIRED":
            apr_id = f"apr_{uuid.uuid4().hex[:10]}"
            record = {
                "id": apr_id, "scopeId": clean_scope, "toolName": tool_name, "requestedBy": user_id,
                "requestedRole": role, "parameters": parameters, "status": "PENDING_APPROVAL",
                "correlationId": corr_id, "createdAt": datetime.now(timezone.utc).isoformat(),
                "decidedAt": None, "decidedBy": None, "decisionNote": None,
            }
            with self._lock:
                self.repository.insert_approval(record)
            self._append_audit(clean_scope, user_id, session_id, tool_name, "QUEUE_APPROVAL", parameters, "PENDING", f"Onay kaydı açıldı: {apr_id}", corr_id)
            return {"allowed": True, "status": "PENDING_APPROVAL", "approval": record, "correlationId": corr_id}

        executor = self.executor_registry.get(tool_name)
        if executor is not None:
            result = executor(scope_id=clean_scope, user_id=user_id, role=role, parameters=parameters, correlation_id=corr_id)
            self._append_audit(clean_scope, user_id, session_id, tool_name, "EXECUTE", parameters, "NOT_REQUIRED", f"{tier} aracı yürütüldü", corr_id)
            return {"allowed": True, "status": "EXECUTED", "executed": True, "tier": tier, "scopeId": clean_scope, "result": result, "correlationId": corr_id}
        self._append_audit(clean_scope, user_id, session_id, tool_name, "AUTHORIZE", parameters, "NOT_REQUIRED", f"{tier} aracı yetkilendirildi (executor yok)", corr_id)
        return {"allowed": True, "status": "AUTHORIZED", "executed": False, "tier": tier, "scopeId": clean_scope, "correlationId": corr_id}

    def decide_approval(
        self, approval_id: str, decision: Literal["APPROVED", "REJECTED"], actor_id: str,
        actor_role: RoleName, *, scope_id: str | None = None, decision_note: str | None = None,
    ) -> dict[str, Any]:
        if "APPROVAL_REQUIRED" not in ROLE_PERMISSIONS.get(actor_role, set()):
            raise PermissionError(f"Rol '{actor_role}' onay karar yetkisine sahip değil.")
        with self._lock:
            rec = self.repository.get_approval(approval_id)
            if not rec:
                raise KeyError(f"Approval not found: {approval_id}")
            if scope_id and rec.get("scopeId") and rec["scopeId"] != scope_id:
                raise PermissionError(f"Kapsam ihlali: onay kaydı '{scope_id}' kapsamına ait değil.")
            restricted = TOOL_ROLE_RESTRICTIONS.get(rec["toolName"])
            if restricted is not None and actor_role not in restricted:
                raise PermissionError(f"Rol '{actor_role}' '{rec['toolName']}' onayını imzalayamaz.")
            if decision == "APPROVED" and actor_role != "admin" and rec["requestedBy"] == actor_id:
                raise PermissionError("Görevler ayrılığı ihlali: talep eden kullanıcı kendi onayını imzalayamaz.")
            if rec["status"] != "PENDING_APPROVAL":
                return rec
            exec_res: dict[str, Any] = {"executed": False, "executionStatus": "REJECTED" if decision == "REJECTED" else "APPROVED_PENDING_EXECUTION"}
            if decision == "APPROVED":
                executor = self.executor_registry.get(rec["toolName"])
                if executor is not None:
                    try:
                        out = executor(scope_id=rec.get("scopeId", "default"), user_id=actor_id, role=actor_role, parameters=rec["parameters"], correlation_id=rec["correlationId"])
                        exec_res = {"executed": True, "executionStatus": "EXECUTED", "executionResult": out}
                    except Exception as exc:
                        self._append_audit(rec.get("scopeId", "default"), actor_id, "gateway", rec["toolName"], "APPROVAL_EXECUTION_FAILED", rec["parameters"], "DENIED", f"Executor başarısız: {exc}"[:500], rec["correlationId"])
                        raise RuntimeError(f"Approved action executor failed for {rec['toolName']}: {exc}") from exc
            updated = self.repository.update_approval_decision(approval_id, decision, actor_id, datetime.now(timezone.utc).isoformat(), decision_note) or rec
            updated = {**updated, **exec_res}
        audit_action = f"APPROVAL_{decision}" if not exec_res["executed"] else "APPROVAL_EXECUTED"
        self._append_audit(rec.get("scopeId", "default"), actor_id, "gateway", rec["toolName"], audit_action, rec["parameters"], decision, f"Onay kararı: {decision} ({exec_res['executionStatus']})", rec["correlationId"])
        return updated

    def list_approvals(self, scope_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock:
            return self.repository.list_approvals(scope_id=scope_id, limit=limit)

    def list_audit_logs(self, scope_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock:
            return self.repository.list_audit_logs(scope_id=scope_id, limit=limit)

    def _append_audit(self, scope_id: str, user_id: str, session_id: str, tool_name: str, action: str, params: dict[str, Any], approval_status: str, summary: str, correlation_id: str) -> None:
        entry = {
            "id": f"aud_{uuid.uuid4().hex[:12]}", "scopeId": scope_id, "userId": user_id,
            "sessionId": session_id, "toolName": tool_name, "action": action, "parameters": params,
            "approvalStatus": approval_status, "summary": summary, "correlationId": correlation_id,
            "occurredAt": datetime.now(timezone.utc).isoformat(), "immutable": True,
        }
        with self._lock:
            self.repository.append_audit(entry)


gateway_store = ActionGatewayStore()
