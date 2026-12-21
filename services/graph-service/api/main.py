"""FastAPI Single-Writer Graph API Service (Phase 6 — LadybugDB)."""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from config import settings
from engine.ladybug_store import LadybugGraphStore

store = LadybugGraphStore(settings.graph_db_path, settings.graph_snapshot_path)

app = FastAPI(title="Siparis Takip — LadybugDB Single-Writer Graph API", version="0.6.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class GraphBatchPayload(BaseModel):
    event_id: str | None = None
    idempotency_key: str | None = None
    nodes: list[dict[str, Any]] = Field(default_factory=list)
    edges: list[dict[str, Any]] = Field(default_factory=list)


@app.get("/api/health/graph")
@app.get("/api/graph/health")
async def health_graph() -> dict[str, Any]:
    stats = store.stats()
    engine_mode = "ladybug" if stats.get("engine_mode") == "ladybugdb-embedded" else "property_graph_fallback"
    return {"ok": True, "engineMode": engine_mode, **stats}


@app.get("/api/graph/stats")
async def graph_stats() -> dict[str, Any]:
    return store.stats()


@app.get("/api/graph/verify")
async def graph_verify() -> dict[str, Any]:
    return store.verify_integrity()


@app.post("/api/graph/upsert")
async def graph_upsert(body: GraphBatchPayload) -> dict[str, Any]:
    try:
        return store.upsert_batch(
            body.nodes,
            body.edges,
            event_id=body.event_id,
            idempotency_key=body.idempotency_key,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/graph/rebuild")
async def graph_rebuild(body: GraphBatchPayload) -> dict[str, Any]:
    try:
        return store.rebuild_and_verify(body.nodes, body.edges)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/graph/neighbors/{node_id}")
async def graph_neighbors(node_id: str) -> dict[str, Any]:
    res = store.get_neighbors(node_id)
    if not res["found"]:
        raise HTTPException(status_code=404, detail=f"Node not found: {node_id}")
    return res


@app.get("/api/graph/impact/product/{product_id}")
async def graph_product_impact(product_id: str) -> dict[str, Any]:
    res = store.get_product_impact(product_id)
    if not res["found"]:
        raise HTTPException(status_code=404, detail=f"Product node not found: {product_id}")
    return res
