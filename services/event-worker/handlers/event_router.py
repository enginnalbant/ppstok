"""Canonical Outbox Event Router (Guide §5.2 & §5.3).

Transforms each of the 21 canonical business outbox events into:
  1. Idempotent LadybugDB Graph Node/Edge upserts (carrying Core source_id).
  2. AI DB audit / business knowledge summary record.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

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


def _node(label: str, source_id: str, name: str, metadata: dict[str, Any], version: int = 1) -> dict[str, Any]:
    return {
        "id": f"{label.upper()}-{source_id}",
        "label": label,
        "source_id": str(source_id),
        "source_system": "CORE",
        "name": str(name or source_id),
        "metadata": metadata,
        "last_synced_at": datetime.now(timezone.utc).isoformat(),
        "source_version": version,
    }


def build_graph_projection(event: dict[str, Any]) -> dict[str, Any]:
    event_id = str(event.get("event_id") or event.get("id") or "")
    event_type = str(event.get("event_type") or event.get("eventType") or "")
    agg_id = str(event.get("aggregate_id") or event.get("aggregateId") or "")
    payload = event.get("payload") or {}
    version = int(event.get("source_version") or event.get("sourceVersion") or 1)

    if event_type not in SUPPORTED_EVENT_TYPES:
        raise ValueError(f"Unknown outbox event_type: {event_type}")

    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []

    if event_type.startswith("Stock"):
        prod_id = str(payload.get("productCode") or payload.get("partId") or agg_id)
        prod_name = str(payload.get("productName") or prod_id)
        wh_id = str(payload.get("warehouseId") or payload.get("locationId") or "MAIN-WH")
        nodes.append(_node("Product", prod_id, prod_name, {"unit": payload.get("unit", "Ad")}, version))
        nodes.append(_node("Warehouse", wh_id, str(payload.get("warehouseName") or wh_id), {}, version))
        nodes.append(_node("StockMovement", agg_id, f"{event_type}:{prod_id}", {"qty": payload.get("quantity", 0)}, version))
        edges.append({"source": f"PRODUCT-{prod_id}", "target": f"WAREHOUSE-{wh_id}", "type": "STORED_AT", "event_id": event_id})
        rel = "MOVED_TO" if event_type in ("StockReceived", "StockTransferred") else "MOVED_FROM"
        edges.append({"source": f"STOCKMOVEMENT-{agg_id}", "target": f"WAREHOUSE-{wh_id}", "type": rel, "event_id": event_id})

    elif event_type == "PurchaseRequestCreated":
        prod_id = str(payload.get("productCode") or agg_id)
        nodes.append(_node("Product", prod_id, str(payload.get("productName") or prod_id), {}, version))
        nodes.append(_node("PurchaseRequest", agg_id, f"Talep:{prod_id}", {"qty": payload.get("quantity", 0)}, version))
        edges.append({"source": f"PRODUCT-{prod_id}", "target": f"PURCHASEREQUEST-{agg_id}", "type": "REQUESTED_AS", "event_id": event_id})

    elif event_type in ("SupplierQuoteReceived", "SupplierQuoteUpdated"):
        prod_id = str(payload.get("productCode") or agg_id)
        sup_id = str(payload.get("supplierId") or payload.get("cariId") or "UNKNOWN-SUP")
        nodes.append(_node("Product", prod_id, str(payload.get("productName") or prod_id), {}, version))
        nodes.append(_node("Supplier", sup_id, str(payload.get("supplierName") or sup_id), {}, version))
        nodes.append(_node("SupplierQuote", agg_id, f"Teklif:{agg_id}", {"unitPrice": payload.get("unitPrice", 0)}, version))
        edges.append({"source": f"SUPPLIER-{sup_id}", "target": f"PRODUCT-{prod_id}", "type": "SUPPLIES", "event_id": event_id})
        edges.append({"source": f"SUPPLIERQUOTE-{agg_id}", "target": f"PRODUCT-{prod_id}", "type": "QUOTED_FOR", "event_id": event_id})

    elif event_type.startswith("PurchaseOrder"):
        sup_id = str(payload.get("cariId") or payload.get("supplierId") or "UNKNOWN-SUP")
        po_name = str(payload.get("orderNo") or agg_id)
        nodes.append(_node("Supplier", sup_id, str(payload.get("supplierName") or sup_id), {}, version))
        nodes.append(_node("CurrentAccount", sup_id, str(payload.get("supplierName") or sup_id), {}, version))
        nodes.append(_node("PurchaseOrder", agg_id, po_name, {"status": payload.get("status", event_type)}, version))
        edges.append({"source": f"PURCHASEORDER-{agg_id}", "target": f"CURRENTACCOUNT-{sup_id}", "type": "BELONGS_TO", "event_id": event_id})
        for item in payload.get("items") or []:
            pcode = str(item.get("productCode") or "")
            if pcode:
                nodes.append(_node("Product", pcode, str(item.get("productName") or pcode), {}, version))
                edges.append({"source": f"SUPPLIER-{sup_id}", "target": f"PRODUCT-{pcode}", "type": "SUPPLIES", "event_id": event_id})

    elif event_type.startswith("Subcontract"):
        sub_id = str(payload.get("subcontractorId") or payload.get("cariId") or "UNKNOWN-SUB")
        prod_id = str(payload.get("productCode") or payload.get("productName") or agg_id)
        nodes.append(_node("Subcontractor", sub_id, str(payload.get("subcontractorName") or sub_id), {}, version))
        nodes.append(_node("Product", prod_id, str(payload.get("productName") or prod_id), {}, version))
        nodes.append(_node("SubcontractOrder", agg_id, str(payload.get("fasonNo") or agg_id), {"status": payload.get("status", event_type)}, version))
        edges.append({"source": f"PRODUCT-{prod_id}", "target": f"SUBCONTRACTOR-{sub_id}", "type": "OUTSOURCED_TO", "event_id": event_id})
        edges.append({"source": f"SUBCONTRACTORDER-{agg_id}", "target": f"SUBCONTRACTOR-{sub_id}", "type": "PROCESSED_BY", "event_id": event_id})

    else:
        acct_id = str(payload.get("cariId") or agg_id)
        nodes.append(_node("CurrentAccount", acct_id, str(payload.get("cariName") or acct_id), {}, version))
        if event_type == "InvoiceCreated":
            nodes.append(_node("Invoice", agg_id, str(payload.get("documentNo") or agg_id), {"amount": payload.get("amount", 0)}, version))
            edges.append({"source": f"INVOICE-{agg_id}", "target": f"CURRENTACCOUNT-{acct_id}", "type": "BELONGS_TO", "event_id": event_id})
        elif event_type in ("PaymentRecorded", "PaymentReversed"):
            nodes.append(_node("Payment", agg_id, f"{event_type}:{agg_id}", {"amount": payload.get("amount", 0)}, version))
            edges.append({"source": f"PAYMENT-{agg_id}", "target": f"CURRENTACCOUNT-{acct_id}", "type": "BELONGS_TO", "event_id": event_id})

    return {"event_id": event_id, "nodes": nodes, "edges": edges}
