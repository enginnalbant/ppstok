"""Chunking, embedding, row extraction & similarity helpers for RAG engine."""
from __future__ import annotations

import hashlib
import math
import re
from datetime import datetime, timezone
from typing import Any

# Honest active embedding identity (G-02). Swap to an external encoder adapter
# before advertising DECLARED_SEMANTIC_MODEL as the active vector engine.
EMBEDDING_MODEL = "lexical-hash-v1"
EMBEDDING_MODE = "lexical-hash"
DECLARED_SEMANTIC_MODEL = "elastic/multilingual-e5-small"
EMBEDDING_DIM = 384
DEFAULT_ALLOWED_ROLES: tuple[str, ...] = ("viewer", "operator", "procurement_manager", "finance_manager", "admin")
PRICE_ROW_RE = re.compile(
    r"(?P<code>[A-Z0-9][A-Z0-9\-_]{2,18})\s*[,;|\t]+\s*(?P<name>[^,;|\t\n]{2,60}?)\s*[,;|\t]+\s*(?P<price>\d+(?:[.,]\d+)?)\s*(?P<curr>TRY|TL|USD|EUR|₺|\$|€)?",
    re.I,
)


def deterministic_embed(text: str, dim: int = EMBEDDING_DIM) -> list[float]:
    vec = [0.0] * dim
    tokens = re.findall(r"[a-z0-9çğıöşü]+", text.lower())
    if not tokens:
        return vec
    for tok in tokens:
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "little") % dim
        vec[idx] += 1.0 if (digest[4] & 1) == 0 else -1.0
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 6) for v in vec]


def cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


def lexical_overlap(query: str, text: str) -> float:
    q_tokens = set(re.findall(r"[a-z0-9çğıöşü]+", query.lower()))
    if not q_tokens:
        return 0.0
    return len(q_tokens & set(re.findall(r"[a-z0-9çğıöşü]+", text.lower()))) / len(q_tokens)


def parse_iso(ts: str | None) -> datetime | None:
    if not ts:
        return None
    try:
        dt = datetime.fromisoformat(ts.strip().replace("Z", "+00:00"))
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def chunk_document_pages(doc_id: str, clean_scope: str, file_name: str, raw_text: str) -> tuple[list[str], list[dict[str, Any]], list[dict[str, Any]]]:
    pages = [p.strip() for p in re.split(r"\f|---page---|sayfa\s*\d+", raw_text, flags=re.I) if p.strip()] or [raw_text.strip() or "(Boş içerik)"]
    extracted_rows: list[dict[str, Any]] = []
    chunks: list[dict[str, Any]] = []
    chunk_idx = 0
    for page_num, page_text in enumerate(pages, start=1):
        for match in PRICE_ROW_RE.finditer(page_text):
            extracted_rows.append({
                "productCode": match.group("code").upper(), "productName": match.group("name").strip(),
                "unitPrice": float(match.group("price").replace(",", ".")),
                "currency": (match.group("curr") or "TRY").upper(), "pageNumber": page_num,
            })
        for start in range(0, len(page_text), 520):
            piece = page_text[start : start + 520].strip()
            if not piece:
                continue
            chunks.append({
                "id": f"chk_{doc_id}_{chunk_idx}", "documentId": doc_id, "scopeId": clean_scope,
                "fileName": file_name, "chunkIndex": chunk_idx, "pageNumber": page_num,
                "sectionHeading": f"Sayfa {page_num}", "text": piece,
                "embeddingModel": EMBEDDING_MODEL, "embeddingMode": EMBEDDING_MODE,
                "embedding": deterministic_embed(piece),
            })
            chunk_idx += 1
    return pages, extracted_rows, chunks
