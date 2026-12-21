"""SQLite durable repository for AI Action Gateway (append-only audit triggers)."""
from __future__ import annotations

import json
import sqlite3
import threading
from pathlib import Path
from typing import Any


class SqliteGatewayRepository:
    backend_name = "sqlite-durable"

    def __init__(self, db_path: str) -> None:
        self._db_path = db_path
        self._lock = threading.RLock()
        if db_path != ":memory:":
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            cur = self._conn.cursor()
            cur.execute("PRAGMA journal_mode=WAL;")
            cur.execute(
                """CREATE TABLE IF NOT EXISTS ai_gateway_approvals (
                    id TEXT PRIMARY KEY, scope_id TEXT NOT NULL, tool_name TEXT NOT NULL,
                    requested_by TEXT NOT NULL, requested_role TEXT NOT NULL, parameters_json TEXT NOT NULL,
                    status TEXT NOT NULL, correlation_id TEXT NOT NULL, created_at TEXT NOT NULL,
                    decided_at TEXT, decided_by TEXT, decision_note TEXT
                )"""
            )
            cur.execute(
                """CREATE TABLE IF NOT EXISTS ai_audit_logs (
                    id TEXT PRIMARY KEY, scope_id TEXT NOT NULL, user_id TEXT NOT NULL,
                    ai_session_id TEXT NOT NULL, tool_name TEXT NOT NULL, action TEXT NOT NULL,
                    parameters_json TEXT NOT NULL, approval_status TEXT NOT NULL,
                    result_summary TEXT NOT NULL, correlation_id TEXT NOT NULL, occurred_at TEXT NOT NULL
                )"""
            )
            cur.execute("CREATE TRIGGER IF NOT EXISTS trg_sqlite_ai_audit_no_update BEFORE UPDATE ON ai_audit_logs BEGIN SELECT RAISE(ABORT, 'ai_audit_logs is append-only and cannot be modified'); END;")
            cur.execute("CREATE TRIGGER IF NOT EXISTS trg_sqlite_ai_audit_no_delete BEFORE DELETE ON ai_audit_logs BEGIN SELECT RAISE(ABORT, 'ai_audit_logs is append-only and cannot be deleted'); END;")
            self._conn.commit()

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    @staticmethod
    def _row_to_approval(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"], "scopeId": row["scope_id"], "toolName": row["tool_name"],
            "requestedBy": row["requested_by"], "requestedRole": row["requested_role"],
            "parameters": json.loads(row["parameters_json"]), "status": row["status"],
            "correlationId": row["correlation_id"], "createdAt": row["created_at"],
            "decidedAt": row["decided_at"], "decidedBy": row["decided_by"], "decisionNote": row["decision_note"],
        }

    @staticmethod
    def _row_to_audit(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"], "scopeId": row["scope_id"], "userId": row["user_id"],
            "sessionId": row["ai_session_id"], "toolName": row["tool_name"], "action": row["action"],
            "parameters": json.loads(row["parameters_json"]), "approvalStatus": row["approval_status"],
            "summary": row["result_summary"], "correlationId": row["correlation_id"],
            "occurredAt": row["occurred_at"], "immutable": True,
        }

    def insert_approval(self, record: dict[str, Any]) -> None:
        with self._lock:
            self._conn.execute(
                "INSERT INTO ai_gateway_approvals (id, scope_id, tool_name, requested_by, requested_role, parameters_json, status, correlation_id, created_at, decided_at, decided_by, decision_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (record["id"], record["scopeId"], record["toolName"], record["requestedBy"], record["requestedRole"], json.dumps(record["parameters"], ensure_ascii=False), record["status"], record["correlationId"], record["createdAt"], record.get("decidedAt"), record.get("decidedBy"), record.get("decisionNote")),
            )
            self._conn.commit()

    def get_approval(self, approval_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute("SELECT * FROM ai_gateway_approvals WHERE id = ?", (approval_id,)).fetchone()
            return self._row_to_approval(row) if row else None

    def update_approval_decision(self, approval_id: str, status: str, decided_by: str, decided_at: str, decision_note: str | None = None) -> dict[str, Any] | None:
        with self._lock:
            self._conn.execute("UPDATE ai_gateway_approvals SET status = ?, decided_by = ?, decided_at = ?, decision_note = ? WHERE id = ? AND status = 'PENDING_APPROVAL'", (status, decided_by, decided_at, decision_note, approval_id))
            self._conn.commit()
            return self.get_approval(approval_id)

    def list_approvals(self, scope_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock:
            sql = "SELECT * FROM ai_gateway_approvals WHERE scope_id = ? ORDER BY created_at DESC LIMIT ?" if scope_id else "SELECT * FROM ai_gateway_approvals ORDER BY created_at DESC LIMIT ?"
            params = (scope_id, limit) if scope_id else (limit,)
            return [self._row_to_approval(r) for r in self._conn.execute(sql, params).fetchall()]

    def append_audit(self, entry: dict[str, Any]) -> None:
        with self._lock:
            self._conn.execute(
                "INSERT INTO ai_audit_logs (id, scope_id, user_id, ai_session_id, tool_name, action, parameters_json, approval_status, result_summary, correlation_id, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (entry["id"], entry.get("scopeId", "default"), entry["userId"], entry["sessionId"], entry["toolName"], entry["action"], json.dumps(entry["parameters"], ensure_ascii=False), entry["approvalStatus"], entry["summary"], entry["correlationId"], entry["occurredAt"]),
            )
            self._conn.commit()

    def list_audit_logs(self, scope_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock:
            sql = "SELECT * FROM ai_audit_logs WHERE scope_id = ? ORDER BY rowid DESC LIMIT ?" if scope_id else "SELECT * FROM ai_audit_logs ORDER BY rowid DESC LIMIT ?"
            params = (scope_id, limit) if scope_id else (limit,)
            return [self._row_to_audit(r) for r in self._conn.execute(sql, params).fetchall()]
