//! Canonical Knowledge Graph schema (15 node labels & 15 relationship types).

pub const NODE_LABELS: &[&str] = &[
    "Product",
    "Supplier",
    "Customer",
    "Warehouse",
    "StockMovement",
    "PurchaseRequest",
    "SupplierQuote",
    "PurchaseOrder",
    "Subcontractor",
    "SubcontractOrder",
    "WorkOrder",
    "Invoice",
    "Payment",
    "CurrentAccount",
    "Document",
];

pub const RELATIONSHIP_TYPES: &[&str] = &[
    "SUPPLIES",
    "QUOTED_FOR",
    "REQUESTED_AS",
    "ORDERED_AS",
    "DELIVERED_AS",
    "STORED_AT",
    "MOVED_FROM",
    "MOVED_TO",
    "CONSUMED_BY",
    "OUTSOURCED_TO",
    "PROCESSED_BY",
    "RETURNED_FROM",
    "INVOICED_BY",
    "PAID_BY",
    "BELONGS_TO",
];

pub const CANONICAL_REL_PAIRS: &[(&str, &str, &str)] = &[
    ("SUPPLIES", "Supplier", "Product"),
    ("QUOTED_FOR", "SupplierQuote", "Product"),
    ("REQUESTED_AS", "Product", "PurchaseRequest"),
    ("ORDERED_AS", "PurchaseRequest", "PurchaseOrder"),
    ("DELIVERED_AS", "PurchaseOrder", "StockMovement"),
    ("STORED_AT", "Product", "Warehouse"),
    ("MOVED_FROM", "StockMovement", "Warehouse"),
    ("MOVED_TO", "StockMovement", "Warehouse"),
    ("CONSUMED_BY", "Product", "WorkOrder"),
    ("OUTSOURCED_TO", "Product", "Subcontractor"),
    ("PROCESSED_BY", "SubcontractOrder", "Subcontractor"),
    ("RETURNED_FROM", "SubcontractOrder", "Warehouse"),
    ("INVOICED_BY", "PurchaseOrder", "Invoice"),
    ("PAID_BY", "Invoice", "Payment"),
    ("BELONGS_TO", "PurchaseOrder", "CurrentAccount"),
];

pub fn is_valid_node_label(label: &str) -> bool {
    NODE_LABELS.contains(&label)
}

pub fn is_valid_relationship_type(rel: &str) -> bool {
    RELATIONSHIP_TYPES.contains(&rel)
}

pub fn build_node_table_ddl(label: &str) -> Result<String, String> {
    if !is_valid_node_label(label) {
        return Err(format!("Unsupported graph node label: {label}"));
    }
    Ok(format!(
        "CREATE NODE TABLE IF NOT EXISTS {label} (id STRING PRIMARY KEY, source_id STRING, source_system STRING, name STRING, metadata_json STRING, last_synced_at STRING, source_version INT64);"
    ))
}

pub fn build_rel_table_ddl(
    rel_type: &str,
    from_label: &str,
    to_label: &str,
) -> Result<String, String> {
    if !is_valid_relationship_type(rel_type) {
        return Err(format!("Unsupported relationship type: {rel_type}"));
    }
    Ok(format!(
        "CREATE REL TABLE IF NOT EXISTS {rel_type} (FROM {from_label} TO {to_label}, event_id STRING, weight DOUBLE, metadata_json STRING, last_synced_at STRING);"
    ))
}

pub fn bootstrap_cypher_statements() -> Vec<String> {
    let mut out = Vec::with_capacity(NODE_LABELS.len() + CANONICAL_REL_PAIRS.len());
    for label in NODE_LABELS {
        if let Ok(ddl) = build_node_table_ddl(label) {
            out.push(ddl);
        }
    }
    for (rel, src, dst) in CANONICAL_REL_PAIRS {
        if let Ok(ddl) = build_rel_table_ddl(rel, src, dst) {
            out.push(ddl);
        }
    }
    out
}
