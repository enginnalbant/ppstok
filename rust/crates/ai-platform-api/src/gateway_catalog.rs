//! 25-tool Action Gateway catalog, RBAC tier checks & parameter safety guards.

use serde_json::Value;

pub const MAX_QUANTITY: f64 = 50_000.0;
pub const MAX_AMOUNT_TRY: f64 = 2_500_000.0;

pub fn tool_tier(tool: &str) -> Option<&'static str> {
    match tool {
        "get_stock"
        | "get_stock_history"
        | "get_product_details"
        | "get_supplier_prices"
        | "get_purchase_requests"
        | "get_purchase_orders"
        | "get_subcontract_orders"
        | "get_subcontract_status"
        | "get_account_balance"
        | "get_account_transactions"
        | "get_graph_relationships"
        | "get_business_analytics"
        | "search_documents" => Some("READ"),
        "create_purchase_request_draft"
        | "create_rfq_draft"
        | "create_purchase_order_draft"
        | "create_subcontract_order_draft"
        | "create_payment_plan_draft"
        | "create_pdf_report"
        | "create_excel_report" => Some("DRAFT"),
        "approve_purchase_order"
        | "confirm_stock_adjustment"
        | "submit_supplier_order"
        | "record_payment"
        | "finalize_subcontract_receipt" => Some("APPROVAL_REQUIRED"),
        _ => None,
    }
}

pub fn role_allows_tier(role: &str, tier: &str) -> bool {
    match role {
        "viewer" => tier == "READ",
        "operator" => tier == "READ" || tier == "DRAFT",
        "procurement_manager" | "finance_manager" | "admin" => true,
        _ => false,
    }
}

pub fn tool_allowed_roles(tool: &str) -> Option<&'static [&'static str]> {
    match tool {
        "get_account_balance" => Some(&["procurement_manager", "finance_manager", "admin"]),
        "get_account_transactions" | "record_payment" => Some(&["finance_manager", "admin"]),
        "approve_purchase_order"
        | "submit_supplier_order"
        | "confirm_stock_adjustment"
        | "finalize_subcontract_receipt" => Some(&["procurement_manager", "admin"]),
        _ => None,
    }
}

fn contains_raw_sql(blob: &str) -> bool {
    let upper = blob.to_uppercase();
    for kw in [
        "DROP ",
        "DELETE ",
        "TRUNCATE ",
        "ALTER ",
        "UPDATE ",
        "INSERT INTO",
        "SELECT * FROM",
    ] {
        if upper.contains(kw) {
            return true;
        }
    }
    false
}

pub fn validate_parameters(params: &Value) -> Option<String> {
    if contains_raw_sql(&params.to_string()) {
        return Some("Güvenlik ihlali: AI doğrudan SQL çalıştıramaz (Guide §14.1).".into());
    }
    for (key, max_val, label, suffix) in [
        ("quantity", MAX_QUANTITY, "Miktar", ""),
        ("amount", MAX_AMOUNT_TRY, "Tutar", " TRY"),
    ] {
        if let Some(raw) = params.get(key).filter(|v| !v.is_null()) {
            let val = raw
                .as_f64()
                .or_else(|| raw.as_str().and_then(|s| s.parse().ok()));
            let Some(num) = val else {
                return Some(format!("{label} sayısal olmalıdır."));
            };
            if num <= 0.0 || num > max_val {
                return Some(format!(
                    "{label} işlem limiti dışında (0 < {label} <= {max_val}{suffix})."
                ));
            }
        }
    }
    None
}
