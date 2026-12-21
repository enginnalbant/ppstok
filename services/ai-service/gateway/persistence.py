"""Durable Persistence Facade & Protocol for AI Action Gateway."""
from __future__ import annotations

import logging
import os
from typing import Any, Protocol

from gateway.persistence_pg import PostgresGatewayRepository
from gateway.persistence_sqlite import SqliteGatewayRepository

logger = logging.getLogger("ai-service.gateway.persistence")


class GatewayRepository(Protocol):
    backend_name: str

    def insert_approval(self, record: dict[str, Any]) -> None: ...
    def get_approval(self, approval_id: str) -> dict[str, Any] | None: ...
    def update_approval_decision(self, approval_id: str, status: str, decided_by: str, decided_at: str, decision_note: str | None = None) -> dict[str, Any] | None: ...
    def list_approvals(self, scope_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]: ...
    def append_audit(self, entry: dict[str, Any]) -> None: ...
    def list_audit_logs(self, scope_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]: ...


def create_gateway_repository(database_url: str = "", sqlite_path: str = "/tmp/siparis_ai_gateway.db") -> GatewayRepository:
    if database_url.strip():
        try:
            __import__("psycopg")
            return PostgresGatewayRepository(database_url.strip())
        except Exception as exc:
            allow_fallback = os.getenv("AI_ALLOW_SQLITE_FALLBACK", "true").lower() in ("1", "true", "yes")
            if not allow_fallback:
                raise RuntimeError(f"PostgreSQL gateway repository required but unavailable: {exc}") from exc
            logger.warning("PostgreSQL gateway repository unavailable (%s); falling back to SQLite at %s", exc, sqlite_path)
    return SqliteGatewayRepository(sqlite_path)


__all__ = ["GatewayRepository", "PostgresGatewayRepository", "SqliteGatewayRepository", "create_gateway_repository"]
