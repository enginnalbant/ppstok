"""Tool catalog, RBAC tier map, restrictions & policy validation for Action Gateway."""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any, Literal

RoleName = Literal["viewer", "operator", "procurement_manager", "finance_manager", "admin"]
ToolTier = Literal["READ", "DRAFT", "APPROVAL_REQUIRED"]

TOOL_CATALOG: dict[str, ToolTier] = {
    "get_stock": "READ", "get_stock_history": "READ", "get_product_details": "READ",
    "get_supplier_prices": "READ", "get_purchase_requests": "READ", "get_purchase_orders": "READ",
    "get_subcontract_orders": "READ", "get_subcontract_status": "READ", "get_account_balance": "READ",
    "get_account_transactions": "READ", "get_graph_relationships": "READ",
    "get_business_analytics": "READ", "search_documents": "READ",
    "create_purchase_request_draft": "DRAFT", "create_rfq_draft": "DRAFT",
    "create_purchase_order_draft": "DRAFT", "create_subcontract_order_draft": "DRAFT",
    "create_payment_plan_draft": "DRAFT", "create_pdf_report": "DRAFT", "create_excel_report": "DRAFT",
    "approve_purchase_order": "APPROVAL_REQUIRED", "confirm_stock_adjustment": "APPROVAL_REQUIRED",
    "submit_supplier_order": "APPROVAL_REQUIRED", "record_payment": "APPROVAL_REQUIRED",
    "finalize_subcontract_receipt": "APPROVAL_REQUIRED",
}

ROLE_PERMISSIONS: dict[RoleName, set[ToolTier]] = {
    "viewer": {"READ"},
    "operator": {"READ", "DRAFT"},
    "procurement_manager": {"READ", "DRAFT", "APPROVAL_REQUIRED"},
    "finance_manager": {"READ", "DRAFT", "APPROVAL_REQUIRED"},
    "admin": {"READ", "DRAFT", "APPROVAL_REQUIRED"},
}

TOOL_ROLE_RESTRICTIONS: dict[str, set[RoleName]] = {
    "get_account_balance": {"procurement_manager", "finance_manager", "admin"},
    "get_account_transactions": {"finance_manager", "admin"},
    "record_payment": {"finance_manager", "admin"},
    "approve_purchase_order": {"procurement_manager", "admin"},
    "submit_supplier_order": {"procurement_manager", "admin"},
    "confirm_stock_adjustment": {"procurement_manager", "admin"},
    "finalize_subcontract_receipt": {"procurement_manager", "admin"},
}

RAW_SQL_PATTERN = re.compile(r"\b(DROP|DELETE|TRUNCATE|ALTER|UPDATE|INSERT\s+INTO|SELECT\s+\*\s+FROM)\b", re.I)


@dataclass(frozen=True)
class GatewayLimits:
    max_quantity: float = 50_000.0
    max_amount_try: float = 2_500_000.0


def validate_gateway_parameters(params: dict[str, Any], limits: GatewayLimits) -> str | None:
    if RAW_SQL_PATTERN.search(json.dumps(params, ensure_ascii=False)):
        return "Güvenlik ihlali: AI doğrudan SQL çalıştıramaz (Guide §14.1)."
    for key, max_val, label in (("quantity", limits.max_quantity, "Miktar"), ("amount", limits.max_amount_try, "Tutar")):
        raw = params.get(key)
        if raw is None:
            continue
        try:
            val = float(raw)
        except (TypeError, ValueError):
            return f"{label} sayısal olmalıdır."
        if val <= 0 or val > max_val:
            suffix = " TRY" if key == "amount" else ""
            return f"{label} işlem limiti dışında (0 < {label.lower()} <= {max_val}{suffix})."
    return None
