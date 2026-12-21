# ADR-002: Canonical RAG Document Store & Browser Cache Boundary

- **Status:** Accepted
- **Date:** 2026-12-21
- **Scope:** `services/ai-service/rag/document_engine.py`, `src/app/features/ai-assistant/services/ai-gateway-rag.service.ts`.

## Context
Previously, both Angular (`AiGatewayRagService` using `localStorage`) and Python (`RagDocumentStore`) maintained independent document/chunk/approval/audit stores, creating split-brain state and client-side role filtering.

## Decision
1. **Python `RagDocumentStore` (backed by `ai-postgres` / SQLite fallback) is the single canonical RAG store** for multi-user document ingestion, chunking, verification, access control, and search.
2. **Permission, tenant/scope, verification, and expiry filtering MUST execute server-side** before returning passages or feeding LLM prompts.
3. **Browser `localStorage` in `AiGatewayRagService`** is restricted to non-authoritative UI cache / offline demo fallback. It must never be treated as the authoritative multi-user store.
4. **Document Lifecycle:** `RECEIVED -> EXTRACTED -> NORMALIZED -> CHUNKED -> EMBEDDED -> INDEXED -> PENDING_VERIFICATION -> VERIFIED` (with terminal/exception states `REJECTED`, `FAILED`, `EXPIRED`, `REVOKED`, `SUPERSEDED`).

## Consequences
- Angular `AiGatewayRagService` delegates to authenticated Python AI API endpoints when remote AI service is configured, and clearly labels local fallback mode when offline.
- Zero cross-tenant or unauthorized-role RAG leakage is enforced on the server.
