"""Pure monotonic stock projection transition logic for event-worker."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from handlers.envelope import PermanentEnvelopeError

STOCK_EVENT_TYPES: frozenset[str] = frozenset({
    "StockReceived",
    "StockIssued",
    "StockTransferred",
    "StockAdjusted",
    "StockReserved",
    "StockReleased",
})

PROJECTION_CONSUMER_NAME = "pg_stock_projection_v1"


@dataclass(frozen=True)
class ProjectionOutcome:
    status: str  # 'APPLIED' | 'DUPLICATE_SKIPPED' | 'STALE_VERSION_SKIPPED' | 'NON_STOCK_PASSTHROUGH'
    event_id: str
    part_id: str | None = None
    source_version: int | None = None
    projected_qty: float | None = None
    reserved_qty: float | None = None


def evaluate_stock_projection_transition(
    existing: dict[str, Any] | None,
    envelope: dict[str, Any],
) -> tuple[str, dict[str, Any] | None]:
    """Pure state transition for a single stock event with monotonic source_version guard."""
    event_type = envelope["event_type"]
    if event_type not in STOCK_EVENT_TYPES:
        return ("NON_STOCK_PASSTHROUGH", None)

    payload = envelope["payload"]
    part_id = str(payload.get("partId") or payload.get("productCode") or envelope["aggregate_id"]).strip()
    if not part_id:
        raise PermanentEnvelopeError("Stock event missing partId/productCode")

    scope_id = str(payload.get("inventoryScopeId") or "default").strip() or "default"
    product_code = str(payload.get("productCode") or part_id).strip()
    incoming_version = int(envelope["source_version"])
    if existing is not None and incoming_version <= int(existing["last_source_version"]):
        return ("STALE_VERSION_SKIPPED", None)

    prev_qty = float(existing["projected_qty"]) if existing is not None else 0.0
    prev_reserved = float(existing["reserved_qty"]) if existing is not None else 0.0
    resulting_qty_raw = payload.get("resultingQty")
    delta_raw = payload.get("quantityDelta")
    movement_raw = payload.get("movementQty", payload.get("quantity", 0))

    if resulting_qty_raw is not None and not isinstance(resulting_qty_raw, bool):
        next_qty = float(resulting_qty_raw)
    elif delta_raw is not None and not isinstance(delta_raw, bool):
        next_qty = prev_qty + float(delta_raw)
    else:
        qty = float(movement_raw or 0)
        next_qty = prev_qty + abs(qty) if event_type == "StockReceived" else (prev_qty - abs(qty) if event_type == "StockIssued" else prev_qty)

    next_reserved = prev_reserved
    if event_type == "StockReserved":
        next_reserved = max(0.0, prev_reserved + abs(float(movement_raw or 0)))
    elif event_type == "StockReleased":
        next_reserved = max(0.0, prev_reserved - abs(float(movement_raw or 0)))

    return ("APPLIED", {
        "inventory_scope_id": scope_id,
        "part_id": part_id,
        "product_code": product_code,
        "last_source_version": incoming_version,
        "last_event_id": envelope["event_id"],
        "projected_qty": round(next_qty, 4),
        "reserved_qty": round(next_reserved, 4),
        "last_warehouse_id": str(payload.get("targetWarehouseId") or payload.get("warehouseId") or (existing or {}).get("last_warehouse_id") or "") or None,
        "last_location_id": str(payload.get("targetLocationId") or payload.get("locationId") or (existing or {}).get("last_location_id") or "") or None,
        "last_movement_type": str(payload.get("lifecycleKind") or event_type),
    })
