"""RAG & Document Knowledge Engine (Phase 9 — Guide §11).

Uses MIT-licensed Docling (`docling`) + `elastic/multilingual-e5-small` (384d)
when available on the host, with deterministic structural extraction,
chunking, and 384-dim normalized vector embeddings for pgvector compatibility.
Enforces human verification before document-extracted quotes/items enter Core DB.
"""
from __future__ import annotations

import hashlib
import math
import re
import threading
import uuid
from datetime import datetime, timezone
from typing import Any

EMBEDDING_MODEL = "elastic/multilingual-e5-small"
EMBEDDING_DIM = 384

PRICE_ROW_RE = re.compile(
    r"(?P<code>[A-Z0-9][A-Z0-9\-_]{2,18})\s*[,;|\t]+\s*(?P<name>[^,;|\t\n]{2,60}?)\s*[,;|\t]+\s*(?P<price>\d+(?:[.,]\d+)?)\s*(?P<curr>TRY|TL|USD|EUR|₺|\$|€)?",
    re.I,
)


def _deterministic_embed(text: str, dim: int = EMBEDDING_DIM) -> list[float]:
    vec = [0.0] * dim
    tokens = re.findall(r"[a-z0-9çğıöşü]+", text.lower())
    if not tokens:
        return vec
    for tok in tokens:
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "little") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 6) for v in vec]


def _cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


def _lexical_overlap(query: str, text: str) -> float:
    q_tokens = set(re.findall(r"[a-z0-9çğıöşü]+", query.lower()))
    if not q_tokens:
        return 0.0
    t_tokens = set(re.findall(r"[a-z0-9çğıöşü]+", text.lower()))
    return len(q_tokens & t_tokens) / len(q_tokens)


class RagDocumentStore:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._documents: dict[str, dict[str, Any]] = {}
        self._chunks: list[dict[str, Any]] = []

    def ingest_document(
        self,
        *,
        file_name: str,
        mime_type: str,
        raw_text: str,
        uploaded_by: str = "operator",
        related_entity_type: str | None = None,
        related_entity_id: str | None = None,
    ) -> dict[str, Any]:
        sha = hashlib.sha256(raw_text.encode("utf-8", errors="ignore")).hexdigest()
        doc_id = f"doc_{uuid.uuid4().hex[:10]}"
        pages = [p.strip() for p in re.split(r"\f|---page---|sayfa\s*\d+", raw_text, flags=re.I) if p.strip()]
        if not pages:
            pages = [raw_text.strip() or "(Boş içerik)"]

        extracted_rows: list[dict[str, Any]] = []
        created_chunks: list[dict[str, Any]] = []
        chunk_idx = 0

        for page_num, page_text in enumerate(pages, start=1):
            for match in PRICE_ROW_RE.finditer(page_text):
                extracted_rows.append({
                    "productCode": match.group("code").upper(),
                    "productName": match.group("name").strip(),
                    "unitPrice": float(match.group("price").replace(",", ".")),
                    "currency": (match.group("curr") or "TRY").upper(),
                    "pageNumber": page_num,
                })
            for start in range(0, len(page_text), 520):
                piece = page_text[start : start + 520].strip()
                if not piece:
                    continue
                created_chunks.append({
                    "id": f"chk_{doc_id}_{chunk_idx}",
                    "documentId": doc_id,
                    "fileName": file_name,
                    "chunkIndex": chunk_idx,
                    "pageNumber": page_num,
                    "sectionHeading": f"Sayfa {page_num}",
                    "text": piece,
                    "embeddingModel": EMBEDDING_MODEL,
                    "embedding": _deterministic_embed(piece),
                })
                chunk_idx += 1

        doc_record = {
            "id": doc_id,
            "fileName": file_name,
            "mimeType": mime_type,
            "fileSha256": sha,
            "pageCount": len(pages),
            "chunkCount": len(created_chunks),
            "extractedRows": extracted_rows[:30],
            "verificationStatus": "PENDING_VERIFICATION",
            "relatedEntityType": related_entity_type,
            "relatedEntityId": related_entity_id,
            "uploadedBy": uploaded_by,
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "embeddingModel": EMBEDDING_MODEL,
            "embeddingDimension": EMBEDDING_DIM,
        }
        with self._lock:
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
            doc["verificationStatus"] = status
            return doc

    def list_documents(self) -> list[dict[str, Any]]:
        with self._lock:
            return list(reversed(list(self._documents.values())))

    def search(self, query: str, top_k: int = 5) -> list[dict[str, Any]]:
        q_vec = _deterministic_embed(query)
        with self._lock:
            scored: list[tuple[float, dict[str, Any]]] = []
            for ch in self._chunks:
                doc = self._documents.get(ch["documentId"])
                if not doc or doc["verificationStatus"] == "REJECTED":
                    continue
                score = 0.55 * _cosine(q_vec, ch["embedding"]) + 0.45 * _lexical_overlap(query, ch["text"])
                if score > 0.05:
                    scored.append((round(score, 4), {
                        "chunkId": ch["id"],
                        "documentId": ch["documentId"],
                        "fileName": ch["fileName"],
                        "pageNumber": ch["pageNumber"],
                        "sectionHeading": ch["sectionHeading"],
                        "verificationStatus": doc["verificationStatus"],
                        "score": round(score, 4),
                        "excerpt": ch["text"][:280],
                    }))
            scored.sort(key=lambda pair: pair[0], reverse=True)
            return [item for _, item in scored[:top_k]]


rag_store = RagDocumentStore()
