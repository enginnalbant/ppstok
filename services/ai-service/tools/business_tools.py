"""PydanticAI typed business tools (strict Read / Draft / Approval-Required boundaries)."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal

PermissionTier = Literal["READ", "DRAFT", "APPROVAL_REQUIRED"]


@dataclass
class AgentRuntimeContext:
    user_id: str
    session_id: str
    correlation_id: str
    permissions: set[PermissionTier] = field(default_factory=lambda: {"READ", "DRAFT"})
    live_snapshot: dict[str, Any] = field(default_factory=dict)
    step_trace: list[dict[str, Any]] = field(default_factory=list)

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


def get_stock_summary(ctx: AgentRuntimeContext, query: str = "") -> dict[str, Any]:
    ctx.require_permission("READ", "get_stock")
    ctx.record_step("get_stock", "Stok verileri inceleniyor")
    items: list[dict[str, Any]] = list(ctx.live_snapshot.get("stocks", []))
    q = query.strip().lower()
    if q:
        items = [
            it for it in items
            if q in str(it.get("productCode", "")).lower() or q in str(it.get("productName", "")).lower()
        ]
    critical = [it for it in items if float(it.get("quantity", 0)) <= float(it.get("safetyStock", 0))]
    return {
        "totalCount": len(items),
        "criticalCount": len(critical),
        "criticalItems": critical[:10],
    }


def get_open_purchase_orders(ctx: AgentRuntimeContext) -> dict[str, Any]:
    ctx.require_permission("READ", "get_purchase_orders")
    ctx.record_step("get_purchase_orders", "Açık siparişler kontrol ediliyor")
    orders: list[dict[str, Any]] = list(ctx.live_snapshot.get("orders", []))
    open_orders = [o for o in orders if not o.get("cancelled") and o.get("status") != "Teslim Edildi"]
    return {"openOrderCount": len(open_orders), "orders": open_orders[:10]}


def get_account_balances(ctx: AgentRuntimeContext) -> dict[str, Any]:
    ctx.require_permission("READ", "get_account_balance")
    ctx.record_step("get_account_balance", "Cari hesap bakiyeleri hesaplanıyor")
    accounts: list[dict[str, Any]] = list(ctx.live_snapshot.get("accounts", []))
    return {"accountCount": len(accounts), "accounts": accounts[:10]}


def get_subcontract_status(ctx: AgentRuntimeContext) -> dict[str, Any]:
    ctx.require_permission("READ", "get_subcontract_status")
    ctx.record_step("get_subcontract_status", "Fason iş durumları inceleniyor")
    jobs: list[dict[str, Any]] = list(ctx.live_snapshot.get("subcontracting", []))
    active = [j for j in jobs if j.get("status") in {"GÖNDERİLDİ", "İŞLEMEDE"}]
    return {"activeSubcontractCount": len(active), "jobs": active[:10]}


def create_purchase_request_draft(
    ctx: AgentRuntimeContext, product_code: str, quantity: float, reason: str
) -> dict[str, Any]:
    ctx.require_permission("DRAFT", "create_purchase_request_draft")
    ctx.record_step("create_purchase_request_draft", "Satınalma talebi taslağı hazırlanıyor")
    if quantity <= 0:
        raise ValueError("Quantity must be greater than zero.")
    return {
        "status": "PENDING_APPROVAL",
        "actionType": "CREATE_PURCHASE_REQUEST",
        "productCode": product_code,
        "quantity": quantity,
        "reason": reason,
        "requiresServerApproval": True,
    }
