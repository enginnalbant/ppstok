"""PostgreSQL durable repository for AI Action Gateway."""
from __future__ import annotations

import json
from typing import Any


class PostgresGatewayRepository:
    backend_name = "postgres-durable"

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url

    def _connect(self) -> Any:
        import psycopg
        from psycopg.rows import dict_row
        return psycopg.connect(self._database_url, row_factory=dict_row)

    @staticmethod
    def _row_to_approval(r: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": r["id"], "scopeId": r["scope_id"], "toolName": r["tool_name"],
            "requestedBy": r["requested_by"], "requestedRole": r["requested_role"],
            "parameters": r["parameters_json"], "status": r["status"],
            "correlationId": r["correlation_id"], "createdAt": str(r["created_at"]),
            "decidedAt": str(r["decided_at"]) if r["decided_at"] else None,
            "decidedBy": r["decided_by"], "decisionNote": r["decision_note"],
        }

    def insert_approval(self, record: dict[str, Any]) -> None:
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(
                "INSERT INTO ai_gateway_approvals (id, scope_id, tool_name, requested_by, requested_role, parameters_json, status, correlation_id, created_at) VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s)",
                (record["id"], record["scopeId"], record["toolName"], record["requestedBy"], record["requestedRole"], json.dumps(record["parameters"], ensure_ascii=False), record["status"], record["correlationId"], record["createdAt"]),
            )
            conn.commit()

    def get_approval(self, approval_id: str) -> dict[str, Any] | None:
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute("SELECT * FROM ai_gateway_approvals WHERE id = %s", (approval_id,))
            row = cur.fetchone()
            return self._row_to_approval(row) if row else None

    def update_approval_decision(self, approval_id: str, status: str, decided_by: str, decided_at: str, decision_note: str | None = None) -> dict[str, Any] | None:
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute("UPDATE ai_gateway_approvals SET status = %s, decided_by = %s, decided_at = %s, decision_note = %s WHERE id = %s AND status = 'PENDING_APPROVAL'", (status, decided_by, decided_at, decision_note, approval_id))
            conn.commit()
        return self.get_approval(approval_id)

    def list_approvals(self, scope_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        with self._connect() as conn, conn.cursor() as cur:
            if scope_id:
                cur.execute("SELECT * FROM ai_gateway_approvals WHERE scope_id = %s ORDER BY created_at DESC LIMIT %s", (scope_id, limit))
            else:
                cur.execute("SELECT * FROM ai_gateway_approvals ORDER BY created_at DESC LIMIT %s", (limit,))
            return [self._row_to_approval(r) for r in cur.fetchall()]

    def append_audit(self, entry: dict[str, Any]) -> None:
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(
                "INSERT INTO ai_audit_logs (user_id, ai_session_id, tool_name, action, parameters_json, approval_status, result_summary, related_entity_ids, correlation_id, occurred_at) VALUES (%s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s, %s)",
                (entry["userId"][:120], entry["sessionId"][:128], entry["toolName"][:120], entry["action"][:80], json.dumps({**entry["parameters"], "_scopeId": entry.get("scopeId", "default")}, ensure_ascii=False), entry["approvalStatus"], entry["summary"], [f"scope:{entry.get('scopeId', 'default')}"], entry["correlationId"][:128], entry["occurredAt"]),
            )
            conn.commit()

    def list_audit_logs(self, scope_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        with self._connect() as conn, conn.cursor() as cur:
            if scope_id:
                cur.execute("SELECT id, user_id, ai_session_id, tool_name, action, parameters_json, approval_status, result_summary, correlation_id, occurred_at FROM ai_audit_logs WHERE related_entity_ids @> ARRAY[%s]::text[] ORDER BY occurred_at DESC LIMIT %s", (f"scope:{scope_id}", limit))
            else:
                cur.execute("SELECT id, user_id, ai_session_id, tool_name, action, parameters_json, approval_status, result_summary, correlation_id, occurred_at FROM ai_audit_logs ORDER BY occurred_at DESC LIMIT %s", (limit,))
            return [
                {"id": str(r["id"]), "scopeId": (r["parameters_json"] or {}).get("_scopeId", "default"), "userId": r["user_id"], "sessionId": r["ai_session_id"], "toolName": r["tool_name"], "action": r["action"], "parameters": r["parameters_json"], "approvalStatus": r["approval_status"], "summary": r["result_summary"], "correlationId": r["correlation_id"], "occurredAt": str(r["occurred_at"]), "immutable": True}
                for r in cur.fetchall()
            ]
