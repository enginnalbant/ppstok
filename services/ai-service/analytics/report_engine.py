"""KPI Analytics & Reporting Specs (Phase 10 — Guide §12 & §13)."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any


def build_analytics_kpi_snapshot(snapshot: dict[str, Any]) -> dict[str, Any]:
    stocks = snapshot.get("stocks") or []
    orders = snapshot.get("orders") or []
    accounts = snapshot.get("accounts") or []
    subcontracting = snapshot.get("subcontracting") or []

    critical_count = sum(
        1 for s in stocks if float(s.get("safetyStock") or 0) > 0 and float(s.get("quantity") or 0) <= float(s.get("safetyStock") or 0)
    )
    total_stock_qty = sum(float(s.get("quantity") or 0) for s in stocks)
    open_orders = [o for o in orders if not o.get("cancelled") and o.get("status") != "Teslim Edildi"]
    active_fason = [f for f in subcontracting if f.get("status") in ("GÖNDERİLDİ", "İŞLEMEDE")]
    fason_remaining = sum(max(0.0, float(f.get("quantity") or 0) - float(f.get("receivedQty") or 0)) for f in active_fason)

    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "stock": {"skuCount": len(stocks), "totalQty": total_stock_qty, "criticalCount": critical_count},
        "procurement": {"openOrderCount": len(open_orders), "totalOrderCount": len(orders)},
        "cari": {"accountCount": len(accounts)},
        "fason": {"activeCount": len(active_fason), "remainingQtyAtSubcontractor": fason_remaining},
    }


def build_pdf_report_spec(report_type: str, title: str, columns: list[str], rows: list[list[Any]]) -> dict[str, Any]:
    """Produces a pdfmake-compatible docDefinition (MIT) on the server."""
    return {
        "engine": "pdfmake",
        "license": "MIT",
        "reportType": report_type,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "docDefinition": {
            "info": {"title": title, "author": "Sipariş Takip AI Document Engine"},
            "content": [
                {"text": title, "style": "header"},
                {"table": {"headerRows": 1, "body": [columns, *rows]}},
            ],
        },
    }


def build_excel_report_spec(report_type: str, sheet_name: str, columns: list[str], rows: list[list[Any]]) -> dict[str, Any]:
    """Produces an ExcelJS-compatible workbook descriptor (MIT)."""
    return {
        "engine": "exceljs",
        "license": "MIT",
        "reportType": report_type,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "sheets": [{"name": sheet_name[:31], "columns": columns, "rows": rows}],
    }
