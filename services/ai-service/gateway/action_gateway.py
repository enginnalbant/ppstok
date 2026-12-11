"""AI Action Gateway — Identity, RBAC, Policy Limits, Persistent Approvals & Audit (Phase 8 / Guide §14)."""
from __future__ import annotations

import json
import re
import threading
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Literal

RoleName = Literal["viewer", "operator", "procurement_manager", "finance_manager", "admin"]
ToolTier = Literal["READ", "DRAFT", "APPROVAL_REQUIRED"]

TOOL_CATALOG: dict[str, ToolTier] = {
    # Read Tools (Guide §14.2)
    "get_stock": "READ",
    "get_stock_history": "READ",
    "get_product_details": "READ",
    "get_supplier_prices": "READ",
    "get_purchase_requests": "READ",
    "get_purchase_orders": "READ",
    "get_subcontract_orders": "READ",
    "get_subcontract_status": "READ",
    "get_account_balance": "READ",
    "get_account_transactions": "READ",
    "get_graph_relationships": "READ",
    "get_business_analytics": "READ",
    "search_documents": "READ",
    # Draft Tools (Guide §14.2)
    "create_purchase_request_draft": "DRAFT",
    "create_rfq_draft": "DRAFT",
    "create_purchase_order_draft": "DRAFT",
    "create_subcontract_order_draft": "DRAFT",
    "create_payment_plan_draft": "DRAFT",
    "create_pdf_report": "DRAFT",
    "create_excel_report": "DRAFT",
    # Approval Required Tools (Guide §14.2)
    "approve_purchase_order": "APPROVAL_REQUIRED",
    "confirm_stock_adjustment": "APPROVAL_REQUIRED",
    "submit_supplier_order": "APPROVAL_REQUIRED",
    "record_payment": "APPROVAL_REQUIRED",
    "finalize_subcontract_receipt": "APPROVAL_REQUIRED",
}

ROLE_PERMISSIONS: dict[RoleName, set[ToolTier]] = {
    "viewer": {"READ"},
    "operator": {"READ", "DRAFT"},
    "procurement_manager": {"READ", "DRAFT", "APPROVAL_REQUIRED"},
    "finance_manager": {"READ", "DRAFT", "APPROVAL_REQUIRED"},
    "admin": {"READ", "DRAFT", "APPROVAL_REQUIRED"},
}

RAW_SQL_PATTERN = re.compile(r"\b(DROP|DELETE|TRUNCATE|ALTER|UPDATE|INSERT\s+INTO|SELECT\s+\*\s+FROM)\b", re.I)


@dataclass(frozen=True)
class GatewayLimits:
    max_quantity: float = 50_000.0
    max_amount_try: float = 2_500_000.0


@dataclass
class ActionGatewayStore:
    limits: GatewayLimits = field(default_factory=GatewayLimits)
    _lock: threading.RLock = field(default_factory=threading.RLock)
    _approvals: dict[str, dict[str, Any]] = field(default_factory=dict)
    _audit_logs: list[dict[str, Any]] = field(default_factory=list)

    def authorize_and_execute(
        self,
        *,
        user_id: str,
        role: RoleName,
        session_id: str,
        tool_name: str,
        parameters: dict[str, Any],
        correlation_id: str | None = None,
    ) -> dict[str, Any]:
        corr_id = correlation_id or f"corr_{uuid.uuid4().hex[:10]}"
        tier = TOOL_CATALOG.get(tool_name)
        if not tier:
            self._append_audit(user_id, session_id, tool_name, "EXECUTE", parameters, "DENIED", "Tanımsız araç reddedildi", corr_id)
            return {"allowed": False, "status": "DENIED", "reason": f"Unknown tool: {tool_name}", "correlationId": corr_id}

        if tier not in ROLE_PERMISSIONS.get(role, {"READ"}):
            reason = f"Rol '{role}' için '{tool_name}' ({tier}) yetkisi yok."
            self._append_audit(user_id, session_id, tool_name, "RBAC_CHECK", parameters, "DENIED", reason, corr_id)
            return {"allowed": False, "status": "DENIED", "reason": reason, "correlationId": corr_id}

        limit_err = self._validate_parameters(parameters)
        if limit_err:
            self._append_audit(user_id, session_id, tool_name, "POLICY_CHECK", parameters, "DENIED", limit_err, corr_id)
            return {"allowed": False, "status": "DENIED", "reason": limit_err, "correlationId": corr_id}

        if tier == "APPROVAL_REQUIRED":
            apr_id = f"apr_{uuid.uuid4().hex[:10]}"
            record = {
                "id": apr_id,
                "toolName": tool_name,
                "requestedBy": user_id,
                "requestedRole": role,
                "parameters": parameters,
                "status": "PENDING_APPROVAL",
                "correlationId": corr_id,
                "createdAt": datetime.now(timezone.utc).isoformat(),
                "decidedAt": None,
                "decidedBy": None,
            }
            with self._lock:
                self._approvals[apr_id] = record
            self._append_audit(user_id, session_id, tool_name, "QUEUE_APPROVAL", parameters, "PENDING", f"Onay kaydı açıldı: {apr_id}", corr_id)
            return {"allowed": True, "status": "PENDING_APPROVAL", "approval": record, "correlationId": corr_id}

        self._append_audit(user_id, session_id, tool_name, "EXECUTE", parameters, "NOT_REQUIRED", f"{tier} aracı doğrulandı", corr_id)
        return {"allowed": True, "status": "EXECUTED", "tier": tier, "correlationId": corr_id}

    def decide_approval(self, approval_id: str, decision: Literal["APPROVED", "REJECTED"], actor_id: str, actor_role: RoleName) -> dict[str, Any]:
        if "APPROVAL_REQUIRED" not in ROLE_PERMISSIONS.get(actor_role, set()):
            raise PermissionError(f"Rol '{actor_role}' onay karar yetkisine sahip değil.")
        with self._lock:
            rec = self._approvals.get(approval_id)
            if not rec:
                raise KeyError(f"Approval not found: {approval_id}")
            if rec["status"] != "PENDING_APPROVAL":
                return rec
            rec["status"] = decision
            rec["decidedAt"] = datetime.now(timezone.utc).isoformat()
            rec["decidedBy"] = actor_id
        self._append_audit(actor_id, "gateway", rec["toolName"], f"APPROVAL_{decision}", rec["parameters"], decision, f"Onay kararı: {decision}", rec["correlationId"])
        return rec

    def list_approvals(self) -> list[dict[str, Any]]:
        with self._lock:
            return list(reversed(list(self._approvals.values())))

    def list_audit_logs(self, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock:
            return list(reversed(self._audit_logs[-limit:]))

    def _validate_parameters(self, params: dict[str, Any]) -> str | None:
        raw_blob = json.dumps(params, ensure_ascii=False)
        if RAW_SQL_PATTERN.search(raw_blob):
            return "Güvenlik ihlali: AI doğrudan SQL çalıştıramaz (Guide §14.1)."
        qty = params.get("quantity")
        if qty is not None:
            try:
                q_val = float(qty)
            except (TypeError, ValueError):
                return "Miktar sayısal olmalıdır."
            if q_val <= 0 or q_val > self.limits.max_quantity:
                return f"Miktar işlem limiti dışında (0 < miktar <= {self.limits.max_quantity})."
        amount = params.get("amount")
        if amount is not None:
            try:
                a_val = float(amount)
            except (TypeError, ValueError):
                return "Tutar sayısal olmalıdır."
            if a_val <= 0 or a_val > self.limits.max_amount_try:
                return f"Tutar işlem limiti dışında (0 < tutar <= {self.limits.max_amount_try} TRY)."
        return None

    def _append_audit(
        self, user_id: str, session_id: str, tool_name: str, action: str,
        params: dict[str, Any], approval_status: str, summary: str, correlation_id: str,
    ) -> None:
        entry = {
            "id": f"aud_{uuid.uuid4().hex[:12]}",
            "userId": user_id,
            "sessionId": session_id,
            "toolName": tool_name,
            "action": action,
            "parameters": params,
            "approvalStatus": approval_status,
            "summary": summary,
            "correlationId": correlation_id,
            "occurredAt": datetime.now(timezone.utc).isoformat(),
            "immutable": True,
        }
        with self._lock:
            self._audit_logs.append(entry)
            if len(self._audit_logs) > 2000:
                self._audit_logs = self._audit_logs[-2000:]


gateway_store = ActionGatewayStore()
