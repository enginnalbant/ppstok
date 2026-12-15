"""FastAPI SSE server for Local AI Business Intelligence (Phase 4 & 5)."""
from __future__ import annotations

import json
import re
import uuid
from typing import Any, AsyncIterator

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import httpx
from pydantic import BaseModel, Field

from agents.bi_agent import build_bi_agent
from analytics.report_engine import build_analytics_kpi_snapshot, build_excel_report_spec, build_pdf_report_spec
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
    allow_origins=settings.resolve_allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    session_id: str = Field(default_factory=lambda: f"sess_{uuid.uuid4().hex[:12]}")
    user_id: str = "operator"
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
    session_id: str = "gateway"
    tool_name: str
    parameters: dict[str, Any] = Field(default_factory=dict)


class GatewayDecisionRequest(BaseModel):
    decision: str
    actor_id: str = "procurement_manager"
    actor_role: RoleName = "procurement_manager"


class DocumentIngestRequest(BaseModel):
    file_name: str
    mime_type: str = "text/plain"
    raw_text: str
    uploaded_by: str = "operator"
    related_entity_type: str | None = None
    related_entity_id: str | None = None


class DocumentVerifyRequest(BaseModel):
    status: str


class VisionCatalogCandidate(BaseModel):
    product_id: str = Field(min_length=1, max_length=128)
    product_code: str = Field(min_length=1, max_length=64)
    product_name: str = Field(min_length=1, max_length=240)
    barcode: str | None = Field(default=None, max_length=128)


class VisionRecognitionRequest(BaseModel):
    image_data_url: str = Field(min_length=30, max_length=5_500_000)
    ocr_text: str = Field(default="", max_length=3000)
    candidates: list[VisionCatalogCandidate] = Field(default_factory=list, max_length=20)
    provider: ProviderKind | None = None
    model_name: str | None = Field(default=None, max_length=128)


def _safe_vision_confidence(value: Any) -> float:
    try:
        return max(0.0, min(1.0, float(value)))
    except (TypeError, ValueError):
        return 0.0


def _vision_json_payload(content: Any) -> dict[str, Any]:
    if isinstance(content, list):
        content = "\n".join(str(part.get("text", "")) for part in content if isinstance(part, dict))
    if not isinstance(content, str):
        raise ValueError("Vision model returned an unsupported response format.")
    cleaned = re.sub(r"^\s*```(?:json)?|\s*```\s*$", "", content.strip(), flags=re.I)
    parsed = json.loads(cleaned)
    if not isinstance(parsed, dict):
        raise ValueError("Vision model response must be a JSON object.")
    return parsed


@app.post("/api/ai/vision/recognize")
async def recognize_stock_label(req: VisionRecognitionRequest) -> dict[str, Any]:
    if not settings.ai_vision_enabled:
        raise HTTPException(status_code=503, detail="Multimodal vision is disabled. Set AI_VISION_ENABLED=true after configuring a vision-capable model.")
    if not re.match(r"^data:image/(?:jpeg|png|webp);base64,", req.image_data_url, flags=re.I):
        raise HTTPException(status_code=400, detail="Image must be a base64 JPEG, PNG, or WebP data URL.")
    runtime = create_model_provider(provider_id=req.provider, model_name=req.model_name)
    conn = runtime.get_openai_connection()
    candidate_payload = [
        {"product_id": c.product_id, "stock_code": c.product_code, "stock_name": c.product_name, "barcode": c.barcode}
        for c in req.candidates
    ]
    prompt = (
        "Inspect this live inventory label image. Read only text and barcode values actually visible in the image. "
        "Use the OCR text as secondary evidence, not as permission to invent missing characters. "
        "Compare the observed values with the supplied catalogue candidates. "
        "Return strict JSON only with keys stock_code, stock_name, barcode, barcode_symbology, "
        "confidence (object with stock_code, stock_name, barcode each 0..1), candidate_product_ids (array), "
        "notes (array). Use null for unreadable fields. Never guess a code or barcode. "
        "candidate_product_ids must contain only exact product_id values from the supplied list. "
        "If the list is empty, return no candidate_product_ids and still extract visible fields. "
        "Do not choose a product solely because its name is semantically similar. "
        f"\nOCR_TEXT:\n{req.ocr_text[:3000]}\nCATALOGUE_CANDIDATES:\n"
        f"{json.dumps(candidate_payload, ensure_ascii=False)}"
    )
    payload = {
        "model": conn["model_name"],
        "temperature": 0,
        "messages": [
            {"role": "system", "content": "You are a visual inventory-label reader. Be conservative. Never invent identifiers. Respond with JSON only."},
            {"role": "user", "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": req.image_data_url}}
            ]}
        ]
    }
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            response = await client.post(
                f"{conn['base_url'].rstrip('/')}/chat/completions",
                headers={"Authorization": f"Bearer {conn['api_key']}"},
                json=payload,
            )
            response.raise_for_status()
            provider_result = response.json()
        message = provider_result["choices"][0]["message"]
        parsed = _vision_json_payload(message.get("content"))
    except httpx.HTTPStatusError as exc:
        raise HTTPException(status_code=502, detail=f"Vision model request failed: HTTP {exc.response.status_code}") from exc
    except (httpx.HTTPError, KeyError, IndexError, ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=502, detail=f"Vision model could not return a valid structured observation: {exc}") from exc

    allowed_ids = {candidate.product_id for candidate in req.candidates}
    raw_ids = parsed.get("candidate_product_ids", [])
    accepted_ids = [str(item) for item in raw_ids if str(item) in allowed_ids] if isinstance(raw_ids, list) else []
    confidence = parsed.get("confidence", {})
    if not isinstance(confidence, dict):
        confidence = {}
    observations = {
        "stock_code": str(parsed["stock_code"]).strip() if parsed.get("stock_code") else None,
        "stock_name": str(parsed["stock_name"]).strip() if parsed.get("stock_name") else None,
        "barcode": str(parsed["barcode"]).strip() if parsed.get("barcode") else None,
        "barcode_symbology": str(parsed["barcode_symbology"]).strip() if parsed.get("barcode_symbology") else None,
        "confidence": {
            key: _safe_vision_confidence(confidence.get(key, 0.0))
            for key in ("stock_code", "stock_name", "barcode")
        }
    }
    notes = parsed.get("notes", [])
    return {
        "observations": observations,
        "candidate_product_ids": accepted_ids,
        "notes": [str(note)[:240] for note in notes[:8]] if isinstance(notes, list) else [],
        "provider": runtime.provider_id,
        "model": runtime.model_name,
        "selection_authorized": False
    }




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
        "visionEnabled": settings.ai_vision_enabled,
        "availableModels": status.available_models,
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
async def stream_chat(req: ChatRequest) -> StreamingResponse:
    async def event_stream() -> AsyncIterator[str]:
        corr_id = f"corr_{uuid.uuid4().hex[:10]}"
        ctx = AgentRuntimeContext(
            user_id=req.user_id,
            session_id=req.session_id,
            correlation_id=corr_id,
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
async def record_feedback(req: FeedbackRequest) -> dict[str, Any]:
    return {"ok": True, **learning_store.record_feedback(message_id=req.message_id, decision=req.decision, reason=req.reason, user_id=req.user_id)}


@app.post("/api/ai/gateway/authorize")
async def gateway_authorize(req: GatewayAuthorizeRequest) -> dict[str, Any]:
    return gateway_store.authorize_and_execute(
        user_id=req.user_id,
        role=req.role,
        session_id=req.session_id,
        tool_name=req.tool_name,
        parameters=req.parameters,
    )


@app.get("/api/ai/gateway/approvals")
async def gateway_approvals() -> dict[str, Any]:
    return {"approvals": gateway_store.list_approvals()}


@app.post("/api/ai/gateway/approvals/{approval_id}/decide")
async def gateway_decide(approval_id: str, req: GatewayDecisionRequest) -> dict[str, Any]:
    if req.decision not in ("APPROVED", "REJECTED"):
        raise HTTPException(status_code=400, detail="Decision must be APPROVED or REJECTED")
    try:
        return {"approval": gateway_store.decide_approval(approval_id, req.decision, req.actor_id, req.actor_role)}
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/ai/gateway/audit")
async def gateway_audit(limit: int = 100) -> dict[str, Any]:
    return {"auditLogs": gateway_store.list_audit_logs(limit=limit)}


@app.post("/api/ai/documents/ingest")
async def rag_ingest(req: DocumentIngestRequest) -> dict[str, Any]:
    return {"document": rag_store.ingest_document(
        file_name=req.file_name,
        mime_type=req.mime_type,
        raw_text=req.raw_text,
        uploaded_by=req.uploaded_by,
        related_entity_type=req.related_entity_type,
        related_entity_id=req.related_entity_id,
    )}


@app.get("/api/ai/documents")
async def rag_list_documents() -> dict[str, Any]:
    return {"documents": rag_store.list_documents()}


@app.post("/api/ai/documents/{doc_id}/verify")
async def rag_verify_document(doc_id: str, req: DocumentVerifyRequest) -> dict[str, Any]:
    try:
        return {"document": rag_store.verify_document(doc_id, req.status)}
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/ai/documents/search")
async def rag_search(query: str, top_k: int = 5) -> dict[str, Any]:
    return {"matches": rag_store.search(query, top_k=top_k)}


class ReportPayloadRequest(BaseModel):
    report_type: str = "executive_summary"
    title: str = "İşletme Raporu"
    columns: list[str] = Field(default_factory=list)
    rows: list[list[Any]] = Field(default_factory=list)


class RuleStatusRequest(BaseModel):
    status: str
    actor: str = "admin"


@app.post("/api/reports/kpi-snapshot")
async def reports_kpi_snapshot(snapshot: dict[str, Any]) -> dict[str, Any]:
    return build_analytics_kpi_snapshot(snapshot)


@app.post("/api/reports/pdf")
async def reports_pdf(req: ReportPayloadRequest) -> dict[str, Any]:
    return build_pdf_report_spec(req.report_type, req.title, req.columns, req.rows)


@app.post("/api/reports/excel")
async def reports_excel(req: ReportPayloadRequest) -> dict[str, Any]:
    return build_excel_report_spec(req.report_type, req.title, req.columns, req.rows)


@app.get("/api/ai/learning")
async def get_learning_snapshot() -> dict[str, Any]:
    return learning_store.snapshot()


@app.get("/api/ai/memory")
async def get_ai_memory() -> dict[str, Any]:
    return {"memory": learning_store.snapshot()["memory"]}


@app.delete("/api/ai/memory/{mem_id}")
async def delete_ai_memory(mem_id: str) -> dict[str, Any]:
    return {"deleted": learning_store.delete_memory(mem_id)}


@app.post("/api/ai/learning/rules/{rule_id}/status")
async def update_rule_status(rule_id: str, req: RuleStatusRequest) -> dict[str, Any]:
    try:
        return {"rule": learning_store.set_rule_status(rule_id, req.status, req.actor)}
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/ai/learning/dataset.jsonl")
async def download_qlora_dataset() -> dict[str, Any]:
    return {"jsonl": learning_store.export_qlora_jsonl()}


@app.get("/api/ai/evaluation")
async def get_evaluation_state() -> dict[str, Any]:
    return eval_store.state()


@app.post("/api/ai/evaluation/run/{model_version_id}")
async def run_evaluation(model_version_id: str) -> dict[str, Any]:
    return {"run": eval_store.run_benchmark(model_version_id)}


@app.post("/api/ai/evaluation/activate/{model_version_id}")
async def activate_model_version(model_version_id: str) -> dict[str, Any]:
    try:
        return {"models": eval_store.promote_or_rollback(model_version_id)}
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
