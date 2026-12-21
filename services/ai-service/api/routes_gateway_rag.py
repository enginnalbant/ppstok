"""Action Gateway & Canonical RAG APIRouter modules."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from api.auth import VerifiedPrincipal, require_permission, require_verified_principal
from api.schemas import (
    DocumentIngestRequest, DocumentVerifyRequest, GatewayAuthorizeRequest, GatewayDecisionRequest,
)
from gateway.action_gateway import gateway_store
from rag.document_engine import rag_store

router = APIRouter()


@router.post("/api/ai/gateway/authorize")
async def gateway_authorize(req: GatewayAuthorizeRequest, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    return gateway_store.authorize_and_execute(
        user_id=principal.uid, role=principal.role, scope_id=principal.scope_id,
        session_id=req.session_id, tool_name=req.tool_name, parameters=req.parameters,
    )


@router.get("/api/ai/gateway/approvals")
async def gateway_approvals(principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    return {"approvals": gateway_store.list_approvals(scope_id=principal.scope_id)}


@router.post("/api/ai/gateway/approvals/{approval_id}/decide")
async def gateway_decide(approval_id: str, req: GatewayDecisionRequest, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "ai.action.approve")
    if req.decision not in ("APPROVED", "REJECTED"):
        raise HTTPException(status_code=400, detail="Decision must be APPROVED or REJECTED")
    try:
        return {"approval": gateway_store.decide_approval(approval_id, req.decision, principal.uid, principal.role, scope_id=principal.scope_id, decision_note=req.decision_note)}
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/api/ai/gateway/audit")
async def gateway_audit(limit: int = 100, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    return {"auditLogs": gateway_store.list_audit_logs(scope_id=principal.scope_id, limit=limit)}


@router.post("/api/ai/documents/ingest")
async def rag_ingest(req: DocumentIngestRequest, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "ai.document.read")
    try:
        return {"document": rag_store.ingest_document(
            file_name=req.file_name, mime_type=req.mime_type, raw_text=req.raw_text,
            uploaded_by=principal.uid, scope_id=principal.scope_id, allowed_roles=req.allowed_roles,
            source_version=req.source_version, expires_at=req.expires_at,
            related_entity_type=req.related_entity_type, related_entity_id=req.related_entity_id,
        )}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/api/ai/documents")
async def rag_list_documents(principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "ai.document.read")
    return {"documents": rag_store.list_documents(scope_id=principal.scope_id, role=principal.role)}


@router.post("/api/ai/documents/{doc_id}/verify")
async def rag_verify_document(doc_id: str, req: DocumentVerifyRequest, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "ai.document.verify")
    try:
        return {"document": rag_store.verify_document(doc_id, req.status)}
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/api/ai/documents/search")
async def rag_search(query: str, top_k: int = 5, verified_only: bool = False, max_age_hours: float | None = None, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "ai.document.read")
    return {"matches": rag_store.search(query, top_k=top_k, scope_id=principal.scope_id, role=principal.role, verified_only=verified_only, max_age_hours=max_age_hours)}
