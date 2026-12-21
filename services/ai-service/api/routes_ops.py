"""Reports, Learning, Memory & Evaluation APIRouter module."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from analytics.report_engine import build_analytics_kpi_snapshot, build_excel_report_spec, build_pdf_report_spec
from api.auth import VerifiedPrincipal, require_permission, require_verified_principal
from api.schemas import FeedbackRequest, ReportPayloadRequest, RuleStatusRequest
from evaluation.eval_harness import eval_store
from learning.learning_engine import learning_store

router = APIRouter()


@router.post("/api/ai/feedback")
async def record_feedback(req: FeedbackRequest, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    return {"ok": True, **learning_store.record_feedback(message_id=req.message_id, decision=req.decision, reason=req.reason, user_id=principal.uid)}


@router.post("/api/reports/kpi-snapshot")
async def reports_kpi_snapshot(snapshot: dict[str, Any], principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "inventory.stock.read")
    return build_analytics_kpi_snapshot(snapshot)


@router.post("/api/reports/pdf")
async def reports_pdf(req: ReportPayloadRequest, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "finance.account.read")
    return build_pdf_report_spec(req.report_type, req.title, req.columns, req.rows)


@router.post("/api/reports/excel")
async def reports_excel(req: ReportPayloadRequest, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "finance.account.read")
    return build_excel_report_spec(req.report_type, req.title, req.columns, req.rows)


@router.get("/api/ai/learning")
async def get_learning_snapshot(principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "ai.document.read")
    return learning_store.snapshot()


@router.get("/api/ai/memory")
async def get_ai_memory(principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "ai.document.read")
    return {"memory": learning_store.snapshot()["memory"]}


@router.delete("/api/ai/memory/{mem_id}")
async def delete_ai_memory(mem_id: str, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "ai.action.approve")
    return {"deleted": learning_store.delete_memory(mem_id)}


@router.post("/api/ai/learning/rules/{rule_id}/status")
async def update_rule_status(rule_id: str, req: RuleStatusRequest, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "ai.action.approve")
    try:
        return {"rule": learning_store.set_rule_status(rule_id, req.status, principal.uid)}
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/api/ai/learning/dataset.jsonl")
async def download_qlora_dataset(principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "admin.membership.manage")
    return {"jsonl": learning_store.export_qlora_jsonl()}


@router.get("/api/ai/evaluation")
async def get_evaluation_state(principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    return eval_store.state()


@router.post("/api/ai/evaluation/run/{model_version_id}")
async def run_evaluation(model_version_id: str, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "ai.action.approve")
    return {"run": eval_store.run_benchmark(model_version_id)}


@router.post("/api/ai/evaluation/activate/{model_version_id}")
async def activate_model_version(model_version_id: str, principal: VerifiedPrincipal = Depends(require_verified_principal)) -> dict[str, Any]:
    require_permission(principal, "admin.membership.manage")
    try:
        return {"models": eval_store.promote_or_rollback(model_version_id)}
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
