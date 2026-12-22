"""Pure stdlib startup validation & redacted summary helpers for AI Service config (Doc 15)."""
from __future__ import annotations

from typing import Any


def validate_ai_settings(cfg: Any) -> None:
    if cfg.ai_model_context_length < 512 or cfg.ai_model_context_length > 262_144:
        raise ValueError("ai_model_context_length out of range [512, 262144]")
    if not (0.0 <= cfg.ai_temperature <= 2.0):
        raise ValueError("ai_temperature out of range [0.0, 2.0]")
    if cfg.app_env == "production":
        if cfg.ai_allow_sqlite_fallback:
            raise RuntimeError("Production AI service forbids ai_allow_sqlite_fallback=true")
        if not cfg.ai_database_url.startswith(("postgresql://", "postgres://")):
            raise RuntimeError("Production AI service requires a valid postgresql:// AI_DATABASE_URL")


def build_redacted_summary(cfg: Any) -> dict[str, Any]:
    return {
        "appEnv": cfg.app_env,
        "commitSha": cfg.commit_sha,
        "aiProvider": cfg.ai_provider,
        "aiModel": cfg.ai_model,
        "databaseConfigured": bool(cfg.ai_database_url.strip()),
        "allowSqliteFallback": cfg.ai_allow_sqlite_fallback,
        "toolApprovalRequired": cfg.ai_tool_approval_required,
        "auditEnabled": cfg.ai_audit_enabled,
        "localApiKey": "[REDACTED]" if cfg.local_api_key else "",
    }
