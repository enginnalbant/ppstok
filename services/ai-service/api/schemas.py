"""Pydantic request schemas for ai-service FastAPI routes."""
from __future__ import annotations

import uuid
from typing import Any

from pydantic import BaseModel, Field

from config import ProviderKind
from gateway.action_gateway import RoleName


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    session_id: str = Field(default_factory=lambda: f"sess_{uuid.uuid4().hex[:12]}")
    user_id: str = "operator"
    role: RoleName = "viewer"
    scope_id: str = "default"
    provider: ProviderKind | None = None
    model_name: str | None = None
    base_url: str | None = None
    live_snapshot: dict[str, Any] = Field(default_factory=dict)
    learned_rules: list[str] = Field(default_factory=list)


class FeedbackRequest(BaseModel):
    message_id: str
    decision: str
    reason: str | None = None
    user_id: str = "operator"


class GatewayAuthorizeRequest(BaseModel):
    user_id: str = "operator"
    role: RoleName = "operator"
    scope_id: str = "default"
    session_id: str = "gateway"
    tool_name: str
    parameters: dict[str, Any] = Field(default_factory=dict)


class GatewayDecisionRequest(BaseModel):
    decision: str
    actor_id: str = "procurement_manager"
    actor_role: RoleName = "procurement_manager"
    scope_id: str | None = None
    decision_note: str | None = None


class DocumentIngestRequest(BaseModel):
    file_name: str
    mime_type: str = "text/plain"
    raw_text: str
    uploaded_by: str = "operator"
    scope_id: str = "default"
    allowed_roles: list[str] | None = None
    source_version: int = 1
    expires_at: str | None = None
    related_entity_type: str | None = None
    related_entity_id: str | None = None


class DocumentVerifyRequest(BaseModel):
    status: str


class ReportPayloadRequest(BaseModel):
    report_type: str = "executive_summary"
    title: str = "İşletme Raporu"
    columns: list[str] = Field(default_factory=list)
    rows: list[list[Any]] = Field(default_factory=list)


class RuleStatusRequest(BaseModel):
    status: str
    actor: str = "admin"
