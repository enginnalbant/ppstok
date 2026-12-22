"""RAG & Document Knowledge Engine (durable repository + honest lexical-hash-v1)."""
from __future__ import annotations

import hashlib
import os
import threading
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from rag.chunker import (
    DEFAULT_ALLOWED_ROLES,
    EMBEDDING_DIM,
    EMBEDDING_MODE,
    EMBEDDING_MODEL,
    chunk_document_pages,
    cosine,
    deterministic_embed,
    lexical_overlap,
    parse_iso,
)
from rag.persistence import RagRepository, create_rag_repository

__all__ = ["DEFAULT_ALLOWED_ROLES", "EMBEDDING_DIM", "EMBEDDING_MODE", "EMBEDDING_MODEL", "RagDocumentStore", "rag_store"]


class RagDocumentStore:
    def __init__(self, repository: RagRepository | None = None) -> None:
        self._lock = threading.RLock()
        self._repo = repository
        self.persistence_backend = repository.backend_name if repository is not None else "in-memory"
        if repository is not None:
            docs, chunks = repository.load_all()
            self._documents: dict[str, dict[str, Any]] = docs
            self._chunks: list[dict[str, Any]] = chunks
        else:
            self._documents = {}
            self._chunks = []

    def ingest_document(
        self, *, file_name: str, mime_type: str, raw_text: str, uploaded_by: str = "operator",
        related_entity_type: str | None = None, related_entity_id: str | None = None,
        scope_id: str = "default", allowed_roles: list[str] | None = None,
        source_version: int = 1, expires_at: str | None = None, created_at: str | None = None,
    ) -> dict[str, Any]:
        if not isinstance(source_version, int) or isinstance(source_version, bool) or source_version < 1:
            raise ValueError("source_version must be a positive integer")
        clean_scope = (scope_id or "default").strip() or "default"
        roles = sorted(set(allowed_roles or DEFAULT_ALLOWED_ROLES))
        doc_id = f"doc_{uuid.uuid4().hex[:10]}"
        pages, extracted_rows, created_chunks = chunk_document_pages(doc_id, clean_scope, file_name, raw_text)
        doc_record = {
            "id": doc_id, "scopeId": clean_scope, "allowedRoles": roles,
            "sourceVersion": source_version, "superseded": False, "expiresAt": expires_at,
            "fileName": file_name, "mimeType": mime_type,
            "fileSha256": hashlib.sha256(raw_text.encode("utf-8", errors="ignore")).hexdigest(),
            "pageCount": len(pages), "chunkCount": len(created_chunks),
            "extractedRows": extracted_rows[:30], "verificationStatus": "PENDING_VERIFICATION",
            "relatedEntityType": related_entity_type, "relatedEntityId": related_entity_id,
            "uploadedBy": uploaded_by, "createdAt": created_at or datetime.now(timezone.utc).isoformat(),
            "embeddingModel": EMBEDDING_MODEL, "embeddingMode": EMBEDDING_MODE, "embeddingDimension": EMBEDDING_DIM,
        }
        with self._lock:
            supersede_ids: list[str] = []
            for existing in self._documents.values():
                if existing["scopeId"] == clean_scope and existing["fileName"] == file_name and int(existing["sourceVersion"]) < source_version:
                    existing["superseded"] = True
                    supersede_ids.append(existing["id"])
            if self._repo is not None:
                self._repo.save_document(doc_record, created_chunks, supersede_ids)
            self._documents[doc_id] = doc_record
            self._chunks.extend(created_chunks)
        return doc_record

    def verify_document(self, doc_id: str, status: str) -> dict[str, Any]:
        if status not in ("VERIFIED", "REJECTED"):
            raise ValueError("Invalid verification status")
        with self._lock:
            doc = self._documents.get(doc_id)
            if not doc:
                raise KeyError(f"Document not found: {doc_id}")
            if self._repo is not None:
                self._repo.update_verification(doc_id, status)
            doc["verificationStatus"] = status
            return doc

    def list_documents(self, scope_id: str | None = None, role: str | None = None) -> list[dict[str, Any]]:
        with self._lock:
            docs = list(reversed(list(self._documents.values())))
            if scope_id:
                docs = [d for d in docs if d.get("scopeId") == scope_id]
            if role and role != "admin":
                docs = [d for d in docs if role in (d.get("allowedRoles") or DEFAULT_ALLOWED_ROLES)]
            return docs

    def search(
        self, query: str, top_k: int = 5, *, scope_id: str | None = None, role: str | None = None,
        verified_only: bool = False, max_age_hours: float | None = None,
        now_iso: str | None = None, exclude_superseded: bool = True,
    ) -> list[dict[str, Any]]:
        q_vec = deterministic_embed(query)
        now_dt = parse_iso(now_iso) or datetime.now(timezone.utc)
        with self._lock:
            scored: list[tuple[float, dict[str, Any]]] = []
            for ch in self._chunks:
                doc = self._documents.get(ch["documentId"])
                if not doc or doc["verificationStatus"] == "REJECTED":
                    continue
                if verified_only and doc["verificationStatus"] != "VERIFIED":
                    continue
                if exclude_superseded and doc.get("superseded"):
                    continue
                if scope_id and doc.get("scopeId") != scope_id:
                    continue
                if role and role != "admin" and role not in (doc.get("allowedRoles") or DEFAULT_ALLOWED_ROLES):
                    continue
                expires_dt = parse_iso(doc.get("expiresAt"))
                if expires_dt is not None and expires_dt <= now_dt:
                    continue
                created_dt = parse_iso(doc.get("createdAt"))
                if max_age_hours is not None and created_dt is not None and now_dt - created_dt > timedelta(hours=max_age_hours):
                    continue
                score = 0.55 * cosine(q_vec, ch["embedding"]) + 0.45 * lexical_overlap(query, ch["text"])
                if score > 0.05:
                    scored.append((round(score, 4), {
                        "chunkId": ch["id"], "documentId": ch["documentId"],
                        "scopeId": doc.get("scopeId", "default"), "sourceVersion": doc.get("sourceVersion", 1),
                        "freshnessStatus": "FRESH", "fileName": ch["fileName"], "pageNumber": ch["pageNumber"],
                        "sectionHeading": ch["sectionHeading"], "verificationStatus": doc["verificationStatus"],
                        "embeddingModel": doc.get("embeddingModel", EMBEDDING_MODEL),
                        "embeddingMode": doc.get("embeddingMode", EMBEDDING_MODE),
                        "score": round(score, 4), "excerpt": ch["text"][:280],
                    }))
            scored.sort(key=lambda pair: pair[0], reverse=True)
            return [item for _, item in scored[:top_k]]


rag_store = RagDocumentStore(
    repository=create_rag_repository(
        database_url=os.getenv("AI_DATABASE_URL", ""),
        sqlite_path=os.getenv("RAG_SQLITE_PATH", "/tmp/siparis_ai_rag.db"),
    )
)
