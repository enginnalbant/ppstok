"""FastAPI SSE server for Local AI Business Intelligence (slim entrypoint)."""
from __future__ import annotations

import json
import uuid
from typing import Any, AsyncIterator

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from agents.bi_agent import build_bi_agent
from api.auth import VerifiedPrincipal, require_verified_principal
from api.observability import CorrelationIdMiddleware, build_runtime_meta
from api.routes_gateway_rag import router as gateway_rag_router
from api.routes_ops import router as ops_router
from api.schemas import ChatRequest
from config import ProviderKind, settings
from gateway.action_gateway import gateway_store
from models.provider import create_model_provider
from rag.document_engine import EMBEDDING_MODE, EMBEDDING_MODEL, rag_store
from tools.business_tools import AgentRuntimeContext

app = FastAPI(title="Local AI Business Intelligence Service", version="1.0.0")
app.add_middleware(CorrelationIdMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(gateway_rag_router)
app.include_router(ops_router)


def _sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@app.get("/api/health/ai")
async def health_ai(provider: ProviderKind | None = None, base_url: str | None = None) -> dict[str, Any]:
    runtime = create_model_provider(provider_id=provider, base_url=base_url)
    status = await runtime.check_health()
    meta = build_runtime_meta("ai-service", "1.0.0", runtime_mode=f"{gateway_store.persistence_backend}/{EMBEDDING_MODE}")
    return {
        **meta,
        "liveness": True, "readiness": bool(gateway_store.persistence_backend and rag_store.persistence_backend),
        "provider": status.provider, "baseUrl": status.base_url,
        "defaultModel": runtime.model_name, "reachable": status.reachable,
        "availableModels": status.available_models, "gatewayPersistence": gateway_store.persistence_backend,
        "ragPersistence": rag_store.persistence_backend, "embeddingModel": EMBEDDING_MODEL,
        "embeddingMode": EMBEDDING_MODE, "config": settings.redacted_summary(), "error": status.error,
    }


@app.get("/api/ai/providers")
async def list_providers() -> dict[str, Any]:
    providers: list[ProviderKind] = ["ollama", "llama_cpp", "vllm", "openai_compatible"]
    statuses = []
    for pid in providers:
        h = await create_model_provider(provider_id=pid).check_health()
        statuses.append({"id": h.provider, "baseUrl": h.base_url, "reachable": h.reachable, "availableModels": h.available_models})
    return {"activeProvider": settings.ai_provider, "activeModel": settings.ai_model, "providers": statuses}


@app.post("/api/ai/chat")
async def stream_chat(req: ChatRequest, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> StreamingResponse:
    async def event_stream() -> AsyncIterator[str]:
        corr_id = f"corr_{uuid.uuid4().hex[:10]}"
        ctx = AgentRuntimeContext(user_id=principal.uid, session_id=req.session_id, correlation_id=corr_id, role=principal.role, scope_id=principal.scope_id, live_snapshot=req.live_snapshot)
        yield _sse("step", {"index": 1, "toolName": "router", "label": "Yerel AI modeli bağlanıyor", "status": "running"})
        try:
            agent = build_bi_agent(provider_id=req.provider, model_name=req.model_name, base_url=req.base_url, learned_rules=req.learned_rules)
            result = await agent.run(req.message, deps=ctx)
            for step in ctx.step_trace:
                yield _sse("step", step)
            yield _sse("token", {"text": str(result.output)})
            yield _sse("done", {"correlationId": corr_id, "provider": req.provider or settings.ai_provider, "model": req.model_name or settings.ai_model, "steps": ctx.step_trace})
        except Exception as exc:  # noqa: BLE001
            yield _sse("error", {"message": str(exc), "correlationId": corr_id})

    return StreamingResponse(event_stream(), media_type="text/event-stream")
