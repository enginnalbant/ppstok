"""Durable Repository Adapters for RAG Documents & Chunks (G-01 / ADR-002)."""
from __future__ import annotations

import json
import logging
import os
import sqlite3
import threading
from pathlib import Path
from typing import Any, Protocol

logger = logging.getLogger("ai-service.rag.persistence")


class RagRepository(Protocol):
    backend_name: str

    def save_document(self, doc: dict[str, Any], chunks: list[dict[str, Any]], supersede_ids: list[str]) -> None: ...
    def update_verification(self, doc_id: str, status: str) -> dict[str, Any] | None: ...
    def load_all(self) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]]]: ...


class SqliteRagRepository:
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
                """CREATE TABLE IF NOT EXISTS rag_documents (
                    id TEXT PRIMARY KEY, scope_id TEXT NOT NULL, file_name TEXT NOT NULL,
                    source_version INTEGER NOT NULL, superseded INTEGER NOT NULL DEFAULT 0,
                    verification_status TEXT NOT NULL, doc_json TEXT NOT NULL, created_at TEXT NOT NULL
                )"""
            )
            cur.execute(
                """CREATE TABLE IF NOT EXISTS rag_document_chunks (
                    id TEXT PRIMARY KEY, document_id TEXT NOT NULL, scope_id TEXT NOT NULL,
                    chunk_index INTEGER NOT NULL, chunk_json TEXT NOT NULL
                )"""
            )
            cur.execute("CREATE INDEX IF NOT EXISTS idx_rag_docs_scope ON rag_documents(scope_id, created_at DESC)")
            cur.execute("CREATE INDEX IF NOT EXISTS idx_rag_chunks_doc ON rag_document_chunks(document_id, chunk_index)")
            self._conn.commit()

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def save_document(self, doc: dict[str, Any], chunks: list[dict[str, Any]], supersede_ids: list[str]) -> None:
        with self._lock:
            cur = self._conn.cursor()
            for old_id in supersede_ids:
                row = cur.execute("SELECT doc_json FROM rag_documents WHERE id = ?", (old_id,)).fetchone()
                if row:
                    old_doc = json.loads(row["doc_json"])
                    old_doc["superseded"] = True
                    cur.execute("UPDATE rag_documents SET superseded = 1, doc_json = ? WHERE id = ?", (json.dumps(old_doc, ensure_ascii=False), old_id))
            cur.execute(
                "INSERT OR REPLACE INTO rag_documents (id, scope_id, file_name, source_version, superseded, verification_status, doc_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (doc["id"], doc["scopeId"], doc["fileName"], int(doc["sourceVersion"]), 1 if doc.get("superseded") else 0, doc["verificationStatus"], json.dumps(doc, ensure_ascii=False), doc["createdAt"]),
            )
            cur.executemany(
                "INSERT OR REPLACE INTO rag_document_chunks (id, document_id, scope_id, chunk_index, chunk_json) VALUES (?, ?, ?, ?, ?)",
                [(ch["id"], ch["documentId"], ch["scopeId"], int(ch["chunkIndex"]), json.dumps(ch, ensure_ascii=False)) for ch in chunks],
            )
            self._conn.commit()

    def update_verification(self, doc_id: str, status: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute("SELECT doc_json FROM rag_documents WHERE id = ?", (doc_id,)).fetchone()
            if not row:
                return None
            doc = json.loads(row["doc_json"])
            doc["verificationStatus"] = status
            self._conn.execute("UPDATE rag_documents SET verification_status = ?, doc_json = ? WHERE id = ?", (status, json.dumps(doc, ensure_ascii=False), doc_id))
            self._conn.commit()
            return doc

    def load_all(self) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]]]:
        with self._lock:
            docs = {r["id"]: json.loads(r["doc_json"]) for r in self._conn.execute("SELECT id, doc_json FROM rag_documents ORDER BY created_at ASC").fetchall()}
            chunks = [json.loads(r["chunk_json"]) for r in self._conn.execute("SELECT chunk_json FROM rag_document_chunks ORDER BY document_id ASC, chunk_index ASC").fetchall()]
            return docs, chunks


class PostgresRagRepository:
    backend_name = "postgres-durable"

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url
        self._ensure_schema()

    def _connect(self) -> Any:
        import psycopg
        return psycopg.connect(self._database_url)

    def _ensure_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """CREATE TABLE IF NOT EXISTS rag_documents (
                    id TEXT PRIMARY KEY, scope_id TEXT NOT NULL, file_name TEXT NOT NULL,
                    source_version INTEGER NOT NULL, superseded BOOLEAN NOT NULL DEFAULT FALSE,
                    verification_status TEXT NOT NULL, doc_json JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL
                )"""
            )
            conn.execute(
                """CREATE TABLE IF NOT EXISTS rag_document_chunks (
                    id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES rag_documents(id) ON DELETE CASCADE,
                    scope_id TEXT NOT NULL, chunk_index INTEGER NOT NULL, chunk_json JSONB NOT NULL
                )"""
            )
            conn.commit()

    def save_document(self, doc: dict[str, Any], chunks: list[dict[str, Any]], supersede_ids: list[str]) -> None:
        with self._connect() as conn:
            for old_id in supersede_ids:
                row = conn.execute("SELECT doc_json FROM rag_documents WHERE id = %s", (old_id,)).fetchone()
                if row:
                    old_doc = row[0] if isinstance(row[0], dict) else json.loads(row[0])
                    old_doc["superseded"] = True
                    conn.execute("UPDATE rag_documents SET superseded = TRUE, doc_json = %s::jsonb WHERE id = %s", (json.dumps(old_doc, ensure_ascii=False), old_id))
            conn.execute(
                """INSERT INTO rag_documents (id, scope_id, file_name, source_version, superseded, verification_status, doc_json, created_at)
                   VALUES (%s, %s, %s, %s, %s, %s, %s::jsonb, %s::timestamptz)
                   ON CONFLICT (id) DO UPDATE SET superseded = EXCLUDED.superseded, verification_status = EXCLUDED.verification_status, doc_json = EXCLUDED.doc_json""",
                (doc["id"], doc["scopeId"], doc["fileName"], int(doc["sourceVersion"]), bool(doc.get("superseded")), doc["verificationStatus"], json.dumps(doc, ensure_ascii=False), doc["createdAt"]),
            )
            for ch in chunks:
                conn.execute(
                    """INSERT INTO rag_document_chunks (id, document_id, scope_id, chunk_index, chunk_json)
                       VALUES (%s, %s, %s, %s, %s::jsonb)
                       ON CONFLICT (id) DO UPDATE SET chunk_json = EXCLUDED.chunk_json""",
                    (ch["id"], ch["documentId"], ch["scopeId"], int(ch["chunkIndex"]), json.dumps(ch, ensure_ascii=False)),
                )
            conn.commit()

    def update_verification(self, doc_id: str, status: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute("SELECT doc_json FROM rag_documents WHERE id = %s", (doc_id,)).fetchone()
            if not row:
                return None
            doc = row[0] if isinstance(row[0], dict) else json.loads(row[0])
            doc["verificationStatus"] = status
            conn.execute("UPDATE rag_documents SET verification_status = %s, doc_json = %s::jsonb WHERE id = %s", (status, json.dumps(doc, ensure_ascii=False), doc_id))
            conn.commit()
            return doc

    def load_all(self) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]]]:
        with self._connect() as conn:
            docs = {r[0]: (r[1] if isinstance(r[1], dict) else json.loads(r[1])) for r in conn.execute("SELECT id, doc_json FROM rag_documents ORDER BY created_at ASC").fetchall()}
            chunks = [(r[0] if isinstance(r[0], dict) else json.loads(r[0])) for r in conn.execute("SELECT chunk_json FROM rag_document_chunks ORDER BY document_id ASC, chunk_index ASC").fetchall()]
            return docs, chunks


def create_rag_repository(database_url: str = "", sqlite_path: str = "/tmp/siparis_ai_rag.db") -> RagRepository:
    if database_url.strip():
        try:
            __import__("psycopg")
            return PostgresRagRepository(database_url.strip())
        except Exception as exc:
            allow_fallback = os.getenv("AI_ALLOW_SQLITE_FALLBACK", "true").lower() in ("1", "true", "yes")
            if not allow_fallback:
                raise RuntimeError(f"PostgreSQL RAG repository required but unavailable: {exc}") from exc
            logger.warning("PostgreSQL RAG repository unavailable (%s); falling back to SQLite at %s", exc, sqlite_path)
    return SqliteRagRepository(sqlite_path)
