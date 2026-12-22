"""Immutable parameter-hash binding for AI Action Gateway approvals (Intelligence Spec 06 §3 & §5)."""
from __future__ import annotations

import hashlib
import json
from typing import Any


def compute_approval_param_hash(tool_name: str, scope_id: str, parameters: dict[str, Any]) -> str:
    canonical = json.dumps(
        {
            "tool": tool_name.strip(),
            "scope": (scope_id or "default").strip(),
            "parameters": parameters,
        },
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def verify_approval_binding(
    approval_record: dict[str, Any],
    tool_name: str,
    scope_id: str,
    parameters: dict[str, Any],
) -> tuple[bool, str | None]:
    expected_hash = approval_record.get("approvedParamHash")
    if not expected_hash:
        expected_hash = compute_approval_param_hash(
            str(approval_record.get("toolName", "")),
            str(approval_record.get("scopeId", "default")),
            dict(approval_record.get("parameters") or {}),
        )
    actual_hash = compute_approval_param_hash(tool_name, scope_id, parameters)
    if expected_hash != actual_hash:
        return False, "approval invalidated: tool, scope, or canonical parameters changed"
    return True, None
