"""Canonical Outbox Event Router (Guide §5.2 & §5.3 + Wave D / Paket D1).

Transforms each of the 21 canonical business outbox events into:
  1. Idempotent, version-tagged LadybugDB Graph Node/Edge upserts carrying
     Core `source_id`, `source_version`, `event_version`, and `idempotency_key`.
  2. Multi-warehouse transfer projections (`MOVED_FROM` + `MOVED_TO`) and full
     alignment with C1/C2 stock command payloads (`quantityDelta` / `movementQty`).
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from handlers.envelope import (
    SUPPORTED_EVENT_TYPES as ENVELOPE_EVENT_TYPES,
    extract_stock_quantity,
    normalize_outbox_envelope,
)

SUPPORTED_EVENT_TYPES: frozenset[str] = frozenset({
    "StockReceived",
    "StockIssued",
    "StockTransferred",
    "StockAdjusted",
    "StockReserved",
    "StockReleased",
    "PurchaseRequestCreated",
    "SupplierQuoteReceived",
    "SupplierQuoteUpdated",
    "PurchaseOrderCreated",
    "PurchaseOrderApproved",
    "PurchaseOrderDelivered",
    "SubcontractOrderCreated",
    "SubcontractMaterialSent",
    "SubcontractMaterialReturned",
    "SubcontractOperationStarted",
    "SubcontractOperationCompleted",
    "AccountTransactionCreated",
    "InvoiceCreated",
    "PaymentRecorded",
    "PaymentReversed",
})

assert SUPPORTED_EVENT_TYPES == ENVELOPE_EVENT_TYPES


def _node(
    label: str,
    source_id: str,
    name: str,
    metadata: dict[str, Any],
    version: int = 1,
    source_system: str = "CORE_FIRESTORE",
) -> dict[str, Any]:
    return {
        "id": f"{label.upper()}-{source_id}",
        "label": label,
        "source_id": str(source_id),
        "source_system": source_system,
        "name": str(name or source_id),
        "metadata": metadata,
        "last_synced_at": datetime.now(timezone.utc).isoformat(),
        "source_version": version,
    }


def build_graph_projection(event: dict[str, Any]) -> dict[str, Any]:
    env = normalize_outbox_envelope(event)
    event_id = env["event_id"]
    event_type = env["event_type"]
    agg_id = env["aggregate_id"]
    payload = env["payload"]
    version = env["source_version"]
    source_system = env["source_system"]

    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []

    if event_type.startswith("Stock"):
        prod_id = str(payload.get("productCode") or payload.get("partId") or agg_id)
        prod_name = str(payload.get("productName") or prod_id)
        wh_id = str(payload.get("warehouseId") or payload.get("locationId") or "MAIN-WH")
        target_wh_id = str(payload.get("targetWarehouseId") or "").strip()
        qty = extract_stock_quantity(payload)

        nodes.append(_node("Product", prod_id, prod_name, {
            "unit": payload.get("unit", "Ad"),
            "partId": payload.get("partId"),
            "resultingQty": payload.get("resultingQty"),
            "inventoryScopeId": payload.get("inventoryScopeId"),
        }, version, source_system))
        nodes.append(_node("Warehouse", wh_id, str(payload.get("warehouseName") or wh_id), {}, version, source_system))
        nodes.append(_node("StockMovement", agg_id, f"{event_type}:{prod_id}", {
            "qty": abs(qty),
            "quantityDelta": payload.get("quantityDelta", qty),
            "lifecycleKind": payload.get("lifecycleKind"),
            "receiptId": payload.get("receiptId"),
            "receiptNumber": payload.get("receiptNumber"),
            "inventoryScopeId": payload.get("inventoryScopeId"),
        }, version, source_system))

        edges.append({"source": f"PRODUCT-{prod_id}", "target": f"WAREHOUSE-{wh_id}", "type": "STORED_AT", "event_id": event_id})
        if event_type == "StockTransferred" and target_wh_id and target_wh_id != wh_id:
            nodes.append(_node("Warehouse", target_wh_id, str(payload.get("targetWarehouseName") or target_wh_id), {}, version, source_system))
            edges.append({"source": f"PRODUCT-{prod_id}", "target": f"WAREHOUSE-{target_wh_id}", "type": "STORED_AT", "event_id": event_id})
            edges.append({"source": f"STOCKMOVEMENT-{agg_id}", "target": f"WAREHOUSE-{wh_id}", "type": "MOVED_FROM", "event_id": event_id})
            edges.append({"source": f"STOCKMOVEMENT-{agg_id}", "target": f"WAREHOUSE-{target_wh_id}", "type": "MOVED_TO", "event_id": event_id})
        else:
            rel = "MOVED_TO" if event_type in ("StockReceived", "StockTransferred") else "MOVED_FROM"
            edges.append({"source": f"STOCKMOVEMENT-{agg_id}", "target": f"WAREHOUSE-{wh_id}", "type": rel, "event_id": event_id})

    elif event_type == "PurchaseRequestCreated":
        prod_id = str(payload.get("productCode") or agg_id)
        nodes.append(_node("Product", prod_id, str(payload.get("productName") or prod_id), {}, version, source_system))
        nodes.append(_node("PurchaseRequest", agg_id, f"Talep:{prod_id}", {"qty": payload.get("quantity", 0)}, version, source_system))
        edges.append({"source": f"PRODUCT-{prod_id}", "target": f"PURCHASEREQUEST-{agg_id}", "type": "REQUESTED_AS", "event_id": event_id})

    elif event_type in ("SupplierQuoteReceived", "SupplierQuoteUpdated"):
        prod_id = str(payload.get("productCode") or agg_id)
        sup_id = str(payload.get("supplierId") or payload.get("cariId") or "UNKNOWN-SUP")
        nodes.append(_node("Product", prod_id, str(payload.get("productName") or prod_id), {}, version, source_system))
        nodes.append(_node("Supplier", sup_id, str(payload.get("supplierName") or sup_id), {}, version, source_system))
        nodes.append(_node("SupplierQuote", agg_id, f"Teklif:{agg_id}", {"unitPrice": payload.get("unitPrice", 0)}, version, source_system))
        edges.append({"source": f"SUPPLIER-{sup_id}", "target": f"PRODUCT-{prod_id}", "type": "SUPPLIES", "event_id": event_id})
        edges.append({"source": f"SUPPLIERQUOTE-{agg_id}", "target": f"PRODUCT-{prod_id}", "type": "QUOTED_FOR", "event_id": event_id})

    elif event_type.startswith("PurchaseOrder"):
        sup_id = str(payload.get("cariId") or payload.get("supplierId") or "UNKNOWN-SUP")
        po_name = str(payload.get("orderNo") or agg_id)
        nodes.append(_node("Supplier", sup_id, str(payload.get("supplierName") or sup_id), {}, version, source_system))
        nodes.append(_node("CurrentAccount", sup_id, str(payload.get("supplierName") or sup_id), {}, version, source_system))
        nodes.append(_node("PurchaseOrder", agg_id, po_name, {"status": payload.get("status", event_type)}, version, source_system))
        edges.append({"source": f"PURCHASEORDER-{agg_id}", "target": f"CURRENTACCOUNT-{sup_id}", "type": "BELONGS_TO", "event_id": event_id})
        for item in payload.get("items") or []:
            pcode = str(item.get("productCode") or "")
            if pcode:
                nodes.append(_node("Product", pcode, str(item.get("productName") or pcode), {}, version, source_system))
                edges.append({"source": f"SUPPLIER-{sup_id}", "target": f"PRODUCT-{pcode}", "type": "SUPPLIES", "event_id": event_id})

    elif event_type.startswith("Subcontract"):
        sub_id = str(payload.get("subcontractorId") or payload.get("cariId") or "UNKNOWN-SUB")
        prod_id = str(payload.get("productCode") or payload.get("productName") or agg_id)
        nodes.append(_node("Subcontractor", sub_id, str(payload.get("subcontractorName") or sub_id), {}, version, source_system))
        nodes.append(_node("Product", prod_id, str(payload.get("productName") or prod_id), {}, version, source_system))
        nodes.append(_node("SubcontractOrder", agg_id, str(payload.get("fasonNo") or agg_id), {"status": payload.get("status", event_type)}, version, source_system))
        edges.append({"source": f"PRODUCT-{prod_id}", "target": f"SUBCONTRACTOR-{sub_id}", "type": "OUTSOURCED_TO", "event_id": event_id})
        edges.append({"source": f"SUBCONTRACTORDER-{agg_id}", "target": f"SUBCONTRACTOR-{sub_id}", "type": "PROCESSED_BY", "event_id": event_id})

    else:
        acct_id = str(payload.get("cariId") or agg_id)
        nodes.append(_node("CurrentAccount", acct_id, str(payload.get("cariName") or acct_id), {}, version, source_system))
        if event_type == "InvoiceCreated":
            nodes.append(_node("Invoice", agg_id, str(payload.get("documentNo") or agg_id), {"amount": payload.get("amount", 0)}, version, source_system))
            edges.append({"source": f"INVOICE-{agg_id}", "target": f"CURRENTACCOUNT-{acct_id}", "type": "BELONGS_TO", "event_id": event_id})
        elif event_type in ("PaymentRecorded", "PaymentReversed"):
            nodes.append(_node("Payment", agg_id, f"{event_type}:{agg_id}", {"amount": payload.get("amount", 0)}, version, source_system))
            edges.append({"source": f"PAYMENT-{agg_id}", "target": f"CURRENTACCOUNT-{acct_id}", "type": "BELONGS_TO", "event_id": event_id})

    return {
        "event_version": env["event_version"],
        "event_id": event_id,
        "idempotency_key": env["idempotency_key"],
        "source_version": version,
        "nodes": nodes,
        "edges": edges,
    }


__all__ = ["SUPPORTED_EVENT_TYPES", "build_graph_projection"]
