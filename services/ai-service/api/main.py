"""FastAPI SSE server for Local AI Business Intelligence (Phase 4 & 5)."""
from __future__ import annotations

import json
import uuid
from typing import Any, AsyncIterator

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from agents.bi_agent import build_bi_agent
from analytics.report_engine import build_analytics_kpi_snapshot, build_excel_report_spec, build_pdf_report_spec
from api.auth import VerifiedPrincipal, require_permission, require_verified_principal
from config import ProviderKind, settings
from evaluation.eval_harness import eval_store
from gateway.action_gateway import RoleName, gateway_store
from learning.learning_engine import learning_store
from models.provider import create_model_provider
from rag.document_engine import rag_store
from tools.business_tools import AgentRuntimeContext

app = FastAPI(title="Local AI Business Intelligence Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:4200", "http://127.0.0.1:3000", "http://127.0.0.1:4200"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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


def _sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@app.get("/api/health/ai")
async def health_ai(provider: ProviderKind | None = None, base_url: str | None = None) -> dict[str, Any]:
    runtime = create_model_provider(provider_id=provider, base_url=base_url)
    status = await runtime.check_health()
    return {
        "service": "ai-service",
        "provider": status.provider,
        "baseUrl": status.base_url,
        "defaultModel": runtime.model_name,
        "reachable": status.reachable,
        "availableModels": status.available_models,
        "gatewayPersistence": gateway_store.persistence_backend,
        "error": status.error,
    }


@app.get("/api/ai/providers")
async def list_providers() -> dict[str, Any]:
    providers: list[ProviderKind] = ["ollama", "llama_cpp", "vllm", "openai_compatible"]
    statuses = []
    for pid in providers:
        h = await create_model_provider(provider_id=pid).check_health()
        statuses.append({
            "id": h.provider,
            "baseUrl": h.base_url,
            "reachable": h.reachable,
            "availableModels": h.available_models,
        })
    return {"activeProvider": settings.ai_provider, "activeModel": settings.ai_model, "providers": statuses}


@app.post("/api/ai/chat")
async def stream_chat(
    req: ChatRequest,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> StreamingResponse:
    async def event_stream() -> AsyncIterator[str]:
        corr_id = f"corr_{uuid.uuid4().hex[:10]}"
        ctx = AgentRuntimeContext(
            user_id=principal.uid,
            session_id=req.session_id,
            correlation_id=corr_id,
            role=principal.role,
            scope_id=principal.scope_id,
            live_snapshot=req.live_snapshot,
        )
        yield _sse("step", {"index": 1, "toolName": "router", "label": "Yerel AI modeli bağlanıyor", "status": "running"})

        try:
            agent = build_bi_agent(
                provider_id=req.provider,
                model_name=req.model_name,
                base_url=req.base_url,
                learned_rules=req.learned_rules,
            )
            result = await agent.run(req.message, deps=ctx)
            for step in ctx.step_trace:
                yield _sse("step", step)
            yield _sse("token", {"text": str(result.output)})
            yield _sse("done", {
                "correlationId": corr_id,
                "provider": req.provider or settings.ai_provider,
                "model": req.model_name or settings.ai_model,
                "steps": ctx.step_trace,
            })
        except Exception as exc:  # noqa: BLE001
            yield _sse("error", {"message": str(exc), "correlationId": corr_id})

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@app.post("/api/ai/feedback")
async def record_feedback(
    req: FeedbackRequest,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    return {"ok": True, **learning_store.record_feedback(message_id=req.message_id, decision=req.decision, reason=req.reason, user_id=principal.uid)}


@app.post("/api/ai/gateway/authorize")
async def gateway_authorize(
    req: GatewayAuthorizeRequest,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    return gateway_store.authorize_and_execute(
        user_id=principal.uid,
        role=principal.role,
        scope_id=principal.scope_id,
        session_id=req.session_id,
        tool_name=req.tool_name,
        parameters=req.parameters,
    )


@app.get("/api/ai/gateway/approvals")
async def gateway_approvals(
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    return {"approvals": gateway_store.list_approvals(scope_id=principal.scope_id)}


@app.post("/api/ai/gateway/approvals/{approval_id}/decide")
async def gateway_decide(
    approval_id: str,
    req: GatewayDecisionRequest,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    require_permission(principal, "ai.action.approve")
    if req.decision not in ("APPROVED", "REJECTED"):
        raise HTTPException(status_code=400, detail="Decision must be APPROVED or REJECTED")
    try:
        return {
            "approval": gateway_store.decide_approval(
                approval_id,
                req.decision,
                principal.uid,
                principal.role,
                scope_id=principal.scope_id,
                decision_note=req.decision_note,
            )
        }
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/ai/gateway/audit")
async def gateway_audit(
    limit: int = 100,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    return {"auditLogs": gateway_store.list_audit_logs(scope_id=principal.scope_id, limit=limit)}


@app.post("/api/ai/documents/ingest")
async def rag_ingest(
    req: DocumentIngestRequest,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    require_permission(principal, "ai.document.read")
    try:
        return {"document": rag_store.ingest_document(
            file_name=req.file_name,
            mime_type=req.mime_type,
            raw_text=req.raw_text,
            uploaded_by=principal.uid,
            scope_id=principal.scope_id,
            allowed_roles=req.allowed_roles,
            source_version=req.source_version,
            expires_at=req.expires_at,
            related_entity_type=req.related_entity_type,
            related_entity_id=req.related_entity_id,
        )}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/ai/documents")
async def rag_list_documents(
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    require_permission(principal, "ai.document.read")
    return {"documents": rag_store.list_documents(scope_id=principal.scope_id, role=principal.role)}


@app.post("/api/ai/documents/{doc_id}/verify")
async def rag_verify_document(
    doc_id: str,
    req: DocumentVerifyRequest,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    require_permission(principal, "ai.document.verify")
    try:
        return {"document": rag_store.verify_document(doc_id, req.status)}
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/ai/documents/search")
async def rag_search(
    query: str,
    top_k: int = 5,
    verified_only: bool = False,
    max_age_hours: float | None = None,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    require_permission(principal, "ai.document.read")
    return {
        "matches": rag_store.search(
            query,
            top_k=top_k,
            scope_id=principal.scope_id,
            role=principal.role,
            verified_only=verified_only,
            max_age_hours=max_age_hours,
        )
    }


class ReportPayloadRequest(BaseModel):
    report_type: str = "executive_summary"
    title: str = "İşletme Raporu"
    columns: list[str] = Field(default_factory=list)
    rows: list[list[Any]] = Field(default_factory=list)


class RuleStatusRequest(BaseModel):
    status: str
    actor: str = "admin"


@app.post("/api/reports/kpi-snapshot")
async def reports_kpi_snapshot(
    snapshot: dict[str, Any],
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    return build_analytics_kpi_snapshot(snapshot)


@app.post("/api/reports/pdf")
async def reports_pdf(
    req: ReportPayloadRequest,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    return build_pdf_report_spec(req.report_type, req.title, req.columns, req.rows)


@app.post("/api/reports/excel")
async def reports_excel(
    req: ReportPayloadRequest,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    return build_excel_report_spec(req.report_type, req.title, req.columns, req.rows)


@app.get("/api/ai/learning")
async def get_learning_snapshot(
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    return learning_store.snapshot()


@app.get("/api/ai/memory")
async def get_ai_memory(
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    return {"memory": learning_store.snapshot()["memory"]}


@app.delete("/api/ai/memory/{mem_id}")
async def delete_ai_memory(
    mem_id: str,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    return {"deleted": learning_store.delete_memory(mem_id)}


@app.post("/api/ai/learning/rules/{rule_id}/status")
async def update_rule_status(
    rule_id: str,
    req: RuleStatusRequest,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    require_permission(principal, "ai.action.approve")
    try:
        return {"rule": learning_store.set_rule_status(rule_id, req.status, principal.uid)}
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/ai/learning/dataset.jsonl")
async def download_qlora_dataset(
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    require_permission(principal, "admin.membership.manage")
    return {"jsonl": learning_store.export_qlora_jsonl()}


@app.get("/api/ai/evaluation")
async def get_evaluation_state(
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    return eval_store.state()


@app.post("/api/ai/evaluation/run/{model_version_id}")
async def run_evaluation(
    model_version_id: str,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    require_permission(principal, "ai.action.approve")
    return {"run": eval_store.run_benchmark(model_version_id)}


@app.post("/api/ai/evaluation/activate/{model_version_id}")
async def activate_model_version(
    model_version_id: str,
    principal: VerifiedPrincipal = Depends(require_verified_principal),
) -> dict[str, Any]:
    require_permission(principal, "admin.membership.manage")
    try:
        return {"models": eval_store.promote_or_rollback(model_version_id)}
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
