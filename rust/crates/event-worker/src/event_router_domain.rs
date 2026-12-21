//! Domain projection helpers for purchasing, subcontracting & finance events.

use serde_json::{json, Value};

use crate::envelope::OutboxEnvelope;

pub fn pstr<'a>(p: &'a Value, keys: &[&str], fallback: &'a str) -> &'a str {
    keys.iter()
        .find_map(|k| {
            p.get(*k)
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
        })
        .unwrap_or(fallback)
}

pub fn make_node(
    label: &str,
    source_id: &str,
    name: &str,
    metadata: Value,
    env: &OutboxEnvelope,
) -> Value {
    json!({
        "id": format!("{}-{source_id}", label.to_uppercase()),
        "label": label,
        "source_id": source_id,
        "source_system": env.source_system,
        "name": if name.is_empty() { source_id } else { name },
        "metadata": metadata,
        "source_version": env.source_version,
    })
}

pub fn project_domain_event(env: &OutboxEnvelope, nodes: &mut Vec<Value>, edges: &mut Vec<Value>) {
    let p = &env.payload;
    let agg = env.aggregate_id.as_str();
    let eid = env.event_id.as_str();

    if env.event_type == "PurchaseRequestCreated" {
        let prod = pstr(p, &["productCode"], agg);
        nodes.push(make_node(
            "Product",
            prod,
            pstr(p, &["productName"], prod),
            json!({}),
            env,
        ));
        nodes.push(make_node(
            "PurchaseRequest",
            agg,
            &format!("Talep:{prod}"),
            json!({ "qty": p.get("quantity").cloned().unwrap_or(json!(0)) }),
            env,
        ));
        edges.push(json!({ "source": format!("PRODUCT-{prod}"), "target": format!("PURCHASEREQUEST-{agg}"), "type": "REQUESTED_AS", "event_id": eid }));
    } else if env.event_type == "SupplierQuoteReceived" || env.event_type == "SupplierQuoteUpdated"
    {
        let prod = pstr(p, &["productCode"], agg);
        let sup = pstr(p, &["supplierId", "cariId"], "UNKNOWN-SUP");
        nodes.push(make_node(
            "Product",
            prod,
            pstr(p, &["productName"], prod),
            json!({}),
            env,
        ));
        nodes.push(make_node(
            "Supplier",
            sup,
            pstr(p, &["supplierName"], sup),
            json!({}),
            env,
        ));
        nodes.push(make_node(
            "SupplierQuote",
            agg,
            &format!("Teklif:{agg}"),
            json!({ "unitPrice": p.get("unitPrice").cloned().unwrap_or(json!(0)) }),
            env,
        ));
        edges.push(json!({ "source": format!("SUPPLIER-{sup}"), "target": format!("PRODUCT-{prod}"), "type": "SUPPLIES", "event_id": eid }));
        edges.push(json!({ "source": format!("SUPPLIERQUOTE-{agg}"), "target": format!("PRODUCT-{prod}"), "type": "QUOTED_FOR", "event_id": eid }));
    } else if env.event_type.starts_with("PurchaseOrder") {
        let sup = pstr(p, &["cariId", "supplierId"], "UNKNOWN-SUP");
        nodes.push(make_node(
            "Supplier",
            sup,
            pstr(p, &["supplierName"], sup),
            json!({}),
            env,
        ));
        nodes.push(make_node(
            "CurrentAccount",
            sup,
            pstr(p, &["supplierName"], sup),
            json!({}),
            env,
        ));
        nodes.push(make_node(
            "PurchaseOrder",
            agg,
            pstr(p, &["orderNo"], agg),
            json!({ "status": pstr(p, &["status"], &env.event_type) }),
            env,
        ));
        edges.push(json!({ "source": format!("PURCHASEORDER-{agg}"), "target": format!("CURRENTACCOUNT-{sup}"), "type": "BELONGS_TO", "event_id": eid }));
        if let Some(items) = p.get("items").and_then(Value::as_array) {
            for item in items {
                let code = pstr(item, &["productCode"], "");
                if !code.is_empty() {
                    nodes.push(make_node(
                        "Product",
                        code,
                        pstr(item, &["productName"], code),
                        json!({}),
                        env,
                    ));
                    edges.push(json!({ "source": format!("SUPPLIER-{sup}"), "target": format!("PRODUCT-{code}"), "type": "SUPPLIES", "event_id": eid }));
                }
            }
        }
    } else if env.event_type.starts_with("Subcontract") {
        let sub = pstr(p, &["subcontractorId", "cariId"], "UNKNOWN-SUB");
        let prod = pstr(p, &["productCode", "productName"], agg);
        nodes.push(make_node(
            "Subcontractor",
            sub,
            pstr(p, &["subcontractorName"], sub),
            json!({}),
            env,
        ));
        nodes.push(make_node(
            "Product",
            prod,
            pstr(p, &["productName"], prod),
            json!({}),
            env,
        ));
        nodes.push(make_node(
            "SubcontractOrder",
            agg,
            pstr(p, &["fasonNo"], agg),
            json!({ "status": pstr(p, &["status"], &env.event_type) }),
            env,
        ));
        edges.push(json!({ "source": format!("PRODUCT-{prod}"), "target": format!("SUBCONTRACTOR-{sub}"), "type": "OUTSOURCED_TO", "event_id": eid }));
        edges.push(json!({ "source": format!("SUBCONTRACTORDER-{agg}"), "target": format!("SUBCONTRACTOR-{sub}"), "type": "PROCESSED_BY", "event_id": eid }));
    } else {
        let acct = pstr(p, &["cariId"], agg);
        nodes.push(make_node(
            "CurrentAccount",
            acct,
            pstr(p, &["cariName"], acct),
            json!({}),
            env,
        ));
        if env.event_type == "InvoiceCreated" {
            nodes.push(make_node(
                "Invoice",
                agg,
                pstr(p, &["documentNo"], agg),
                json!({ "amount": p.get("amount").cloned().unwrap_or(json!(0)) }),
                env,
            ));
            edges.push(json!({ "source": format!("INVOICE-{agg}"), "target": format!("CURRENTACCOUNT-{acct}"), "type": "BELONGS_TO", "event_id": eid }));
        } else if env.event_type == "PaymentRecorded" || env.event_type == "PaymentReversed" {
            nodes.push(make_node(
                "Payment",
                agg,
                &format!("{}:{agg}", env.event_type),
                json!({ "amount": p.get("amount").cloned().unwrap_or(json!(0)) }),
                env,
            ));
            edges.push(json!({ "source": format!("PAYMENT-{agg}"), "target": format!("CURRENTACCOUNT-{acct}"), "type": "BELONGS_TO", "event_id": eid }));
        }
    }
}
