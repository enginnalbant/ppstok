"""PydanticAI typed business tools (strict Read / Draft / Approval-Required boundaries + Scope/RBAC/Audit — Wave D / Paket D2)."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal

from gateway.action_gateway import ActionGatewayStore, RoleName, gateway_store

PermissionTier = Literal["READ", "DRAFT", "APPROVAL_REQUIRED"]


def _matches_scope(item: dict[str, Any], scope_id: str) -> bool:
    item_scope = item.get("inventoryScopeId") or item.get("scopeId") or item.get("businessScopeId")
    if item_scope is None or str(item_scope).strip() == "":
        return True
    return str(item_scope).strip() == scope_id


@dataclass
class AgentRuntimeContext:
    user_id: str
    session_id: str
    correlation_id: str
    role: RoleName = "viewer"
    scope_id: str = "default"
    permissions: set[PermissionTier] = field(default_factory=lambda: {"READ", "DRAFT"})
    live_snapshot: dict[str, Any] = field(default_factory=dict)
    step_trace: list[dict[str, Any]] = field(default_factory=list)
    gateway: ActionGatewayStore = field(default_factory=lambda: gateway_store)

    def record_step(self, tool_name: str, label: str, status: str = "done") -> None:
        self.step_trace.append({
            "index": len(self.step_trace) + 1,
            "toolName": tool_name,
            "label": label,
            "status": status,
        })

    def require_permission(self, tier: PermissionTier, tool_name: str) -> None:
        if tier not in self.permissions:
            raise PermissionError(f"Tool '{tool_name}' requires '{tier}' permission.")

    def authorize_tool(self, tier: PermissionTier, tool_name: str, parameters: dict[str, Any]) -> None:
        self.require_permission(tier, tool_name)
        decision = self.gateway.authorize_and_execute(
            user_id=self.user_id,
            role=self.role,
            session_id=self.session_id,
            tool_name=tool_name,
            parameters=parameters,
            scope_id=self.scope_id,
            correlation_id=self.correlation_id,
        )
        if not decision.get("allowed"):
            raise PermissionError(str(decision.get("reason") or f"Tool '{tool_name}' denied by Action Gateway."))

    def scoped_items(self, key: str) -> list[dict[str, Any]]:
        raw = list(self.live_snapshot.get(key, []))
        return [it for it in raw if isinstance(it, dict) and _matches_scope(it, self.scope_id)]


def get_stock_summary(ctx: AgentRuntimeContext, query: str = "") -> dict[str, Any]:
    ctx.authorize_tool("READ", "get_stock", {"query": query[:120]})
    ctx.record_step("get_stock", "Stok verileri kapsam filtresiyle inceleniyor")
    items = ctx.scoped_items("stocks")
    q = query.strip().lower()
    if q:
        items = [
            it for it in items
            if q in str(it.get("productCode", "")).lower() or q in str(it.get("productName", "")).lower()
        ]
    critical = [it for it in items if float(it.get("quantity", 0)) <= float(it.get("safetyStock", 0))]
    return {
        "scopeId": ctx.scope_id,
        "totalCount": len(items),
        "criticalCount": len(critical),
        "criticalItems": critical[:10],
    }


def get_open_purchase_orders(ctx: AgentRuntimeContext) -> dict[str, Any]:
    ctx.authorize_tool("READ", "get_purchase_orders", {})
    ctx.record_step("get_purchase_orders", "Açık siparişler kapsam filtresiyle kontrol ediliyor")
    orders = ctx.scoped_items("orders")
    open_orders = [o for o in orders if not o.get("cancelled") and o.get("status") != "Teslim Edildi"]
    return {"scopeId": ctx.scope_id, "openOrderCount": len(open_orders), "orders": open_orders[:10]}


def get_account_balances(ctx: AgentRuntimeContext) -> dict[str, Any]:
    ctx.authorize_tool("READ", "get_account_balance", {})
    ctx.record_step("get_account_balance", "Cari hesap bakiyeleri yetki denetimiyle hesaplanıyor")
    accounts = ctx.scoped_items("accounts")
    return {"scopeId": ctx.scope_id, "accountCount": len(accounts), "accounts": accounts[:10]}


def get_subcontract_status(ctx: AgentRuntimeContext) -> dict[str, Any]:
    ctx.authorize_tool("READ", "get_subcontract_status", {})
    ctx.record_step("get_subcontract_status", "Fason iş durumları inceleniyor")
    jobs = ctx.scoped_items("subcontracting")
    active = [j for j in jobs if j.get("status") in {"GÖNDERİLDİ", "İŞLEMEDE"}]
    return {"scopeId": ctx.scope_id, "activeSubcontractCount": len(active), "jobs": active[:10]}


def create_purchase_request_draft(
    ctx: AgentRuntimeContext, product_code: str, quantity: float, reason: str
) -> dict[str, Any]:
    if quantity <= 0:
        raise ValueError("Quantity must be greater than zero.")
    ctx.authorize_tool(
        "DRAFT",
        "create_purchase_request_draft",
        {"productCode": product_code, "quantity": quantity, "reason": reason[:200]},
    )
    ctx.record_step("create_purchase_request_draft", "Satınalma talebi taslağı hazırlanıyor")
    return {
        "status": "PENDING_APPROVAL",
        "actionType": "CREATE_PURCHASE_REQUEST",
        "scopeId": ctx.scope_id,
        "productCode": product_code,
        "quantity": quantity,
        "reason": reason,
        "requiresServerApproval": True,
    }
