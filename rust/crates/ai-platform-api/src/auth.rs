//! Server-side VerifiedPrincipal, HMAC service tokens & 15-permission RBAC matrix.

use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::crypto::{constant_time_eq, hex_decode, hex_encode, hmac_sha256_hex};

pub const VALID_ROLES: &[&str] = &[
    "viewer",
    "operator",
    "procurement_manager",
    "finance_manager",
    "admin",
];

pub fn role_permissions(role: &str) -> &'static [&'static str] {
    match role {
        "viewer" => &[
            "inventory.stock.read",
            "finance.account.read",
            "ai.document.read",
        ],
        "operator" => &[
            "inventory.stock.read",
            "inventory.stock.receive",
            "inventory.stock.issue",
            "purchasing.request.create",
            "ai.document.read",
        ],
        "procurement_manager" => &[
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
        ],
        "finance_manager" => &[
            "inventory.stock.read",
            "finance.account.read",
            "finance.payment.create",
            "finance.payment.approve",
            "ai.document.read",
            "ai.document.verify",
            "ai.action.approve",
        ],
        "admin" => &[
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
        ],
        _ => &[],
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerifiedPrincipal {
    pub uid: String,
    pub role: String,
    pub scope_id: String,
    #[serde(default = "default_true")]
    pub email_verified: bool,
    #[serde(default = "default_active")]
    pub membership_status: String,
}

fn default_true() -> bool {
    true
}
fn default_active() -> String {
    "ACTIVE".into()
}

impl VerifiedPrincipal {
    pub fn has_permission(&self, perm: &str) -> bool {
        self.membership_status == "ACTIVE" && role_permissions(&self.role).contains(&perm)
    }

    pub fn require_permission(&self, perm: &str) -> Result<(), (StatusCode, Value)> {
        if self.has_permission(perm) {
            Ok(())
        } else {
            Err((
                StatusCode::FORBIDDEN,
                json!({ "detail": format!("Missing required permission: {perm}") }),
            ))
        }
    }
}

pub fn sign_service_token(
    uid: &str,
    role: &str,
    scope_id: &str,
    secret: &str,
    status: &str,
) -> String {
    let payload =
        json!({ "uid": uid, "role": role, "scope_id": scope_id, "status": status }).to_string();
    let payload_hex = hex_encode(payload.as_bytes());
    let sig = hmac_sha256_hex(secret.as_bytes(), payload_hex.as_bytes());
    format!("{payload_hex}.{sig}")
}

pub fn verify_signed_token(token: &str, secret: &str) -> Option<VerifiedPrincipal> {
    let (payload_hex, sig_hex) = token.rsplit_once('.')?;
    let expected = hmac_sha256_hex(secret.as_bytes(), payload_hex.as_bytes());
    if !constant_time_eq(expected.as_bytes(), sig_hex.as_bytes()) {
        return None;
    }
    let raw = hex_decode(payload_hex)?;
    let val: Value = serde_json::from_slice(&raw).ok()?;
    let uid = val.get("uid").and_then(Value::as_str)?.trim().to_string();
    let role = val.get("role").and_then(Value::as_str)?.trim().to_string();
    let scope_id = val
        .get("scope_id")
        .and_then(Value::as_str)?
        .trim()
        .to_string();
    if uid.is_empty() || !VALID_ROLES.contains(&role.as_str()) || scope_id.is_empty() {
        return None;
    }
    Some(VerifiedPrincipal {
        uid,
        role,
        scope_id,
        email_verified: val
            .get("email_verified")
            .and_then(Value::as_bool)
            .unwrap_or(true),
        membership_status: val
            .get("status")
            .and_then(Value::as_str)
            .unwrap_or("ACTIVE")
            .to_uppercase(),
    })
}

pub fn authenticate_headers(
    headers: &HeaderMap,
    secret: &str,
) -> Result<VerifiedPrincipal, (StatusCode, Value)> {
    let auth = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let token = auth
        .strip_prefix("Bearer ")
        .or_else(|| auth.strip_prefix("bearer "))
        .map(str::trim)
        .unwrap_or("");
    if token.is_empty() {
        return Err((
            StatusCode::UNAUTHORIZED,
            json!({ "detail": "Missing or invalid Bearer token" }),
        ));
    }
    if secret.trim().is_empty() {
        return Err((
            StatusCode::UNAUTHORIZED,
            json!({ "detail": "Auth secret not configured" }),
        ));
    }
    let principal = verify_signed_token(token, secret).ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            json!({ "detail": "Token verification failed" }),
        )
    })?;
    if principal.membership_status != "ACTIVE" {
        return Err((
            StatusCode::FORBIDDEN,
            json!({ "detail": format!("Membership is not ACTIVE ({})", principal.membership_status) }),
        ));
    }
    if let Some(req_scope) = headers
        .get("x-scope-id")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        if req_scope != principal.scope_id {
            return Err((
                StatusCode::FORBIDDEN,
                json!({ "detail": "Requested scope does not match verified membership scope" }),
            ));
        }
    }
    Ok(principal)
}
