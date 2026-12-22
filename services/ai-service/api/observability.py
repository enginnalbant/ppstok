"""Structured observability, correlation ID propagation, and secret redaction (Doc 12)."""
from __future__ import annotations

import json
import logging
import os
import re
import uuid
from datetime import datetime, timezone
from typing import Any

SECRET_KEY_RE = re.compile(r"(token|secret|password|authorization|api[_-]?key|credential|cookie)", re.I)
BEARER_RE = re.compile(r"(Bearer\s+)[A-Za-z0-9\-._~+/]+=*", re.I)


def redact_value(key: str, value: Any) -> Any:
    if SECRET_KEY_RE.search(key):
        return "[REDACTED]"
    if isinstance(value, str):
        return BEARER_RE.sub(r"\1[REDACTED]", value)
    if isinstance(value, dict):
        return {k: redact_value(k, v) for k, v in value.items()}
    if isinstance(value, list):
        return [redact_value(key, v) for v in value]
    return value


def format_json_log(
    service: str,
    severity: str,
    message: str,
    *,
    correlation_id: str | None = None,
    operation: str | None = None,
    extra: dict[str, Any] | None = None,
) -> str:
    payload: dict[str, Any] = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "severity": severity.upper(),
        "service": service,
        "environment": os.getenv("APP_ENV", "local"),
        "commitSha": os.getenv("COMMIT_SHA", "dev"),
        "message": BEARER_RE.sub(r"\1[REDACTED]", message),
    }
    if correlation_id:
        payload["correlationId"] = correlation_id
    if operation:
        payload["operation"] = operation
    if extra:
        payload["fields"] = {k: redact_value(k, v) for k, v in extra.items()}
    return json.dumps(payload, ensure_ascii=False)


def build_runtime_meta(service: str, version: str = "1.0.0", runtime_mode: str = "standard") -> dict[str, str]:
    return {
        "service": service,
        "version": version,
        "commitSha": os.getenv("COMMIT_SHA", "dev"),
        "environment": os.getenv("APP_ENV", "local"),
        "runtimeMode": runtime_mode,
    }


def make_correlation_id(incoming: str | None = None) -> str:
    return incoming.strip() if incoming and incoming.strip() else f"corr_{uuid.uuid4().hex[:12]}"


try:
    from starlette.middleware.base import BaseHTTPMiddleware

    class CorrelationIdMiddleware(BaseHTTPMiddleware):
        async def dispatch(self, request: Any, call_next: Any) -> Any:
            corr_id = make_correlation_id(request.headers.get("x-correlation-id"))
            request.state.correlation_id = corr_id
            response = await call_next(request)
            response.headers["X-Correlation-Id"] = corr_id
            return response
except ImportError:  # pragma: no cover - stdlib-only unittest environment
    CorrelationIdMiddleware = None  # type: ignore[assignment,misc]

logger = logging.getLogger("ai-service.observability")
