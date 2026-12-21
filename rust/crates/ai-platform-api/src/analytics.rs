//! KPI analytics snapshots and MIT PDF/Excel report specification builders.

use serde_json::{json, Value};

use crate::crypto::now_iso_utc;

fn num(v: &Value, key: &str) -> f64 {
    v.get(key)
        .and_then(|x| {
            x.as_f64()
                .or_else(|| x.as_str().and_then(|s| s.parse().ok()))
        })
        .unwrap_or(0.0)
}

pub fn build_analytics_kpi_snapshot(snapshot: &Value) -> Value {
    let stocks = snapshot
        .get("stocks")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    let orders = snapshot
        .get("orders")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    let accounts = snapshot
        .get("accounts")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    let fason = snapshot
        .get("subcontracting")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);

    let critical_count = stocks
        .iter()
        .filter(|s| {
            let safety = num(s, "safetyStock");
            safety > 0.0 && num(s, "quantity") <= safety
        })
        .count();
    let total_stock_qty: f64 = stocks.iter().map(|s| num(s, "quantity")).sum();
    let open_order_count = orders
        .iter()
        .filter(|o| {
            o.get("cancelled").and_then(Value::as_bool) != Some(true)
                && o.get("status").and_then(Value::as_str) != Some("Teslim Edildi")
        })
        .count();
    let active_fason: Vec<&Value> = fason
        .iter()
        .filter(|f| {
            matches!(
                f.get("status").and_then(Value::as_str),
                Some("GÖNDERİLDİ" | "İŞLEMEDE")
            )
        })
        .collect();
    let fason_remaining: f64 = active_fason
        .iter()
        .map(|f| (num(f, "quantity") - num(f, "receivedQty")).max(0.0))
        .sum();

    json!({
        "generatedAt": now_iso_utc(),
        "stock": { "skuCount": stocks.len(), "totalQty": total_stock_qty, "criticalCount": critical_count },
        "procurement": { "openOrderCount": open_order_count, "totalOrderCount": orders.len() },
        "cari": { "accountCount": accounts.len() },
        "fason": { "activeCount": active_fason.len(), "remainingQtyAtSubcontractor": fason_remaining },
    })
}

pub fn build_pdf_report_spec(
    report_type: &str,
    title: &str,
    columns: &[String],
    rows: &[Vec<Value>],
) -> Value {
    let mut body: Vec<Value> = Vec::with_capacity(rows.len() + 1);
    body.push(json!(columns));
    for r in rows {
        body.push(json!(r));
    }
    json!({
        "engine": "pdfmake", "license": "MIT", "reportType": report_type, "generatedAt": now_iso_utc(),
        "docDefinition": {
            "info": { "title": title, "author": "Sipariş Takip AI Document Engine (Rust)" },
            "content": [{ "text": title, "style": "header" }, { "table": { "headerRows": 1, "body": body } }],
        },
    })
}

pub fn build_excel_report_spec(
    report_type: &str,
    sheet_name: &str,
    columns: &[String],
    rows: &[Vec<Value>],
) -> Value {
    let name: String = sheet_name.chars().take(31).collect();
    json!({
        "engine": "exceljs", "license": "MIT", "reportType": report_type, "generatedAt": now_iso_utc(),
        "sheets": [{ "name": name, "columns": columns, "rows": rows }],
    })
}
