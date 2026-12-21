"""Server-side Principal Verification, Membership Resolution & RBAC/ABAC Registry (Wave 4 / P1)."""
from __future__ import annotations

import hashlib
import hmac
import json
import os
from dataclasses import dataclass
from typing import Any, Callable

from fastapi import Header, HTTPException

from gateway.action_gateway import RoleName

VALID_ROLES: frozenset[str] = frozenset({
    "viewer",
    "operator",
    "procurement_manager",
    "finance_manager",
    "admin",
})

# Unified Permission Registry (Security_and_Role_Model_Guide §15.3)
ROLE_PERMISSION_MATRIX: dict[RoleName, frozenset[str]] = {
    "viewer": frozenset({
        "inventory.stock.read",
        "finance.account.read",
        "ai.document.read",
    }),
    "operator": frozenset({
        "inventory.stock.read",
        "inventory.stock.receive",
        "inventory.stock.issue",
        "purchasing.request.create",
        "ai.document.read",
    }),
    "procurement_manager": frozenset({
        "inventory.stock.read",
        "inventory.stock.receive",
        "inventory.stock.issue",
        "inventory.stock.adjust",
        "inventory.stock.reverse",
        "purchasing.request.create",
        "purchasing.request.approve",
        "purchasing.order.submit",
        "finance.account.read",
        "ai.document.read",
        "ai.document.verify",
        "ai.action.approve",
    }),
    "finance_manager": frozenset({
        "inventory.stock.read",
        "finance.account.read",
        "finance.payment.create",
        "finance.payment.approve",
        "ai.document.read",
        "ai.document.verify",
        "ai.action.approve",
    }),
    "admin": frozenset({
        "inventory.stock.read",
        "inventory.stock.receive",
        "inventory.stock.issue",
        "inventory.stock.adjust",
        "inventory.stock.reverse",
        "purchasing.request.create",
        "purchasing.request.approve",
        "purchasing.order.submit",
        "finance.account.read",
        "finance.payment.create",
        "finance.payment.approve",
        "ai.document.read",
        "ai.document.verify",
        "ai.action.approve",
        "admin.membership.manage",
    }),
}


@dataclass(frozen=True)
class VerifiedPrincipal:
    uid: str
    role: RoleName
    scope_id: str
    email_verified: bool = True
    membership_status: str = "ACTIVE"
    auth_type: str = "firebase"

    def has_permission(self, permission: str) -> bool:
        return self.membership_status == "ACTIVE" and permission in ROLE_PERMISSION_MATRIX.get(self.role, frozenset())


# Optional pluggable membership resolver (for DB/Firestore or unit tests)
_membership_resolver: Callable[[str, str | None], dict[str, Any] | None] | None = None


def set_membership_resolver(resolver: Callable[[str, str | None], dict[str, Any] | None] | None) -> None:
    global _membership_resolver
    _membership_resolver = resolver


def _verify_signed_service_token(token: str, secret: str) -> VerifiedPrincipal | None:
    """Verifies HMAC-SHA256 signed token: `<json_payload_hex>.<hmac_hex>` for internal workers/tests."""
    if "." not in token:
        return None
    payload_hex, sig_hex = token.rsplit(".", 1)
    expected = hmac.new(secret.encode("utf-8"), payload_hex.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, sig_hex):
        return None
    try:
        claims = json.loads(bytes.fromhex(payload_hex).decode("utf-8"))
    except Exception:
        return None
    uid = str(claims.get("uid") or "").strip()
    role = str(claims.get("role") or "").strip()
    scope_id = str(claims.get("scope_id") or "").strip()
    status = str(claims.get("status") or "ACTIVE").upper()
    if not uid or role not in VALID_ROLES or not scope_id:
        return None
    return VerifiedPrincipal(
        uid=uid,
        role=role,  # type: ignore[arg-type]
        scope_id=scope_id,
        email_verified=bool(claims.get("email_verified", True)),
        membership_status=status,
        auth_type="service",
    )


def sign_service_token(uid: str, role: RoleName, scope_id: str, secret: str, status: str = "ACTIVE") -> str:
    payload_hex = json.dumps({"uid": uid, "role": role, "scope_id": scope_id, "status": status}).encode("utf-8").hex()
    sig_hex = hmac.new(secret.encode("utf-8"), payload_hex.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload_hex}.{sig_hex}"


def _verify_firebase_token(token: str) -> dict[str, Any]:
    import firebase_admin
    from firebase_admin import auth as fb_auth

    if not firebase_admin._apps:
        firebase_admin.initialize_app()
    return fb_auth.verify_id_token(token)


async def require_verified_principal(
    authorization: str | None = Header(default=None),
    x_scope_id: str | None = Header(default=None, alias="X-Scope-Id"),
) -> VerifiedPrincipal:
    """FastAPI dependency: verifies Bearer token and resolves server-side membership.

    Never trusts `user_id`, `role`, `actor_id`, or `scope_id` from request bodies.
    """
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Bearer token")

    token = authorization[7:].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Empty Bearer token")

    secret = os.getenv("AI_SERVICE_AUTH_SECRET", "").strip()
    principal: VerifiedPrincipal | None = None

    if secret:
        principal = _verify_signed_service_token(token, secret)

    if principal is None:
        try:
            decoded = _verify_firebase_token(token)
        except Exception as exc:
            raise HTTPException(status_code=401, detail=f"Token verification failed: {exc}") from exc

        uid = str(decoded.get("uid") or "").strip()
        if not uid:
            raise HTTPException(status_code=401, detail="Token missing uid")

        resolved = _membership_resolver(uid, x_scope_id) if _membership_resolver else None
        if resolved is None:
            raise HTTPException(status_code=403, detail="Active business membership not found")

        role = str(resolved.get("role") or "")
        status = str(resolved.get("status") or "REVOKED").upper()
        scope_id = str(resolved.get("scopeId") or resolved.get("scope_id") or "").strip()
        if role not in VALID_ROLES or not scope_id:
            raise HTTPException(status_code=403, detail="Invalid membership role or scope")

        principal = VerifiedPrincipal(
            uid=uid,
            role=role,  # type: ignore[arg-type]
            scope_id=scope_id,
            email_verified=bool(decoded.get("email_verified", False)),
            membership_status=status,
            auth_type="firebase",
        )

    if principal.membership_status != "ACTIVE":
        raise HTTPException(status_code=403, detail=f"Membership is not ACTIVE ({principal.membership_status})")

    if x_scope_id and x_scope_id.strip() != principal.scope_id:
        raise HTTPException(status_code=403, detail="Requested scope does not match verified membership scope")

    return principal


def require_permission(principal: VerifiedPrincipal, permission: str) -> None:
    if not principal.has_permission(permission):
        raise HTTPException(status_code=403, detail=f"Missing required permission: {permission}")
