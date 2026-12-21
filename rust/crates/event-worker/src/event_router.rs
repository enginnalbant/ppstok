//! Canonical Outbox Event Router converting all 21 event types to Graph projections.

use serde_json::{json, Value};

use crate::envelope::{extract_stock_quantity, normalize_outbox_envelope, PermanentEnvelopeError};
use crate::event_router_domain::{make_node, project_domain_event, pstr};

pub fn build_graph_projection(raw: &Value) -> Result<Value, PermanentEnvelopeError> {
    let env = normalize_outbox_envelope(raw)?;
    let p = &env.payload;
    let agg = env.aggregate_id.as_str();
    let eid = env.event_id.as_str();
    let mut nodes = Vec::new();
    let mut edges = Vec::new();

    if env.event_type.starts_with("Stock") {
        let prod = pstr(p, &["productCode", "partId"], agg);
        let wh = pstr(p, &["warehouseId", "locationId"], "MAIN-WH");
        let target_wh = pstr(p, &["targetWarehouseId"], "");
        let qty = extract_stock_quantity(p)?;
        nodes.push(make_node(
            "Product",
            prod,
            pstr(p, &["productName"], prod),
            json!({ "unit": pstr(p, &["unit"], "Ad"), "resultingQty": p.get("resultingQty") }),
            &env,
        ));
        nodes.push(make_node(
            "Warehouse",
            wh,
            pstr(p, &["warehouseName"], wh),
            json!({}),
            &env,
        ));
        nodes.push(make_node("StockMovement", agg, &format!("{}:{prod}", env.event_type), json!({ "qty": qty.abs(), "quantityDelta": p.get("quantityDelta").cloned().unwrap_or(json!(qty)) }), &env));
        edges.push(json!({ "source": format!("PRODUCT-{prod}"), "target": format!("WAREHOUSE-{wh}"), "type": "STORED_AT", "event_id": eid }));
        if env.event_type == "StockTransferred" && !target_wh.is_empty() && target_wh != wh {
            nodes.push(make_node(
                "Warehouse",
                target_wh,
                pstr(p, &["targetWarehouseName"], target_wh),
                json!({}),
                &env,
            ));
            edges.push(json!({ "source": format!("PRODUCT-{prod}"), "target": format!("WAREHOUSE-{target_wh}"), "type": "STORED_AT", "event_id": eid }));
            edges.push(json!({ "source": format!("STOCKMOVEMENT-{agg}"), "target": format!("WAREHOUSE-{wh}"), "type": "MOVED_FROM", "event_id": eid }));
            edges.push(json!({ "source": format!("STOCKMOVEMENT-{agg}"), "target": format!("WAREHOUSE-{target_wh}"), "type": "MOVED_TO", "event_id": eid }));
        } else {
            let rel = if env.event_type == "StockReceived" || env.event_type == "StockTransferred" {
                "MOVED_TO"
            } else {
                "MOVED_FROM"
            };
            edges.push(json!({ "source": format!("STOCKMOVEMENT-{agg}"), "target": format!("WAREHOUSE-{wh}"), "type": rel, "event_id": eid }));
        }
    } else {
        project_domain_event(&env, &mut nodes, &mut edges);
    }

    Ok(json!({
        "event_version": env.event_version,
        "event_id": eid,
        "idempotency_key": env.idempotency_key,
        "source_version": env.source_version,
        "nodes": nodes,
        "edges": edges,
    }))
}
