"""Unified 15-permission RBAC/ABAC registry for AI platform API."""
from __future__ import annotations

from gateway.action_gateway import RoleName

VALID_ROLES: frozenset[str] = frozenset({
    "viewer",
    "operator",
    "procurement_manager",
    "finance_manager",
    "admin",
})

ROLE_PERMISSION_MATRIX: dict[RoleName, frozenset[str]] = {
    "viewer": frozenset({
        "inventory.stock.read", "finance.account.read", "ai.document.read",
    }),
    "operator": frozenset({
        "inventory.stock.read", "inventory.stock.receive", "inventory.stock.issue",
        "purchasing.request.create", "ai.document.read",
    }),
    "procurement_manager": frozenset({
        "inventory.stock.read", "inventory.stock.receive", "inventory.stock.issue",
        "inventory.stock.adjust", "inventory.stock.reverse", "purchasing.request.create",
        "purchasing.request.approve", "purchasing.order.submit", "finance.account.read",
        "ai.document.read", "ai.document.verify", "ai.action.approve",
    }),
    "finance_manager": frozenset({
        "inventory.stock.read", "finance.account.read", "finance.payment.create",
        "finance.payment.approve", "ai.document.read", "ai.document.verify", "ai.action.approve",
    }),
    "admin": frozenset({
        "inventory.stock.read", "inventory.stock.receive", "inventory.stock.issue",
        "inventory.stock.adjust", "inventory.stock.reverse", "purchasing.request.create",
        "purchasing.request.approve", "purchasing.order.submit", "finance.account.read",
        "finance.payment.create", "finance.payment.approve", "ai.document.read",
        "ai.document.verify", "ai.action.approve", "admin.membership.manage",
    }),
}
