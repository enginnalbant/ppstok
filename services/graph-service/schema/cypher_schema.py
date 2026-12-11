"""Canonical LadybugDB Cypher Schema (Guide §4.2 & §4.3).

Every node strictly carries `id`, `source_id`, `source_system`, `name`,
`last_synced_at`, and `source_version` to guarantee 1:1 traceability with
the Core Database. Graph never creates independent business entities.
"""

from typing import Final

NODE_LABELS: Final[tuple[str, ...]] = (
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
)

RELATIONSHIP_TYPES: Final[tuple[str, ...]] = (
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
)


def build_node_table_ddl(label: str) -> str:
    if label not in NODE_LABELS:
        raise ValueError(f"Unsupported graph node label: {label}")
    return (
        f"CREATE NODE TABLE IF NOT EXISTS {label} ("
        "id STRING PRIMARY KEY, "
        "source_id STRING, "
        "source_system STRING, "
        "name STRING, "
        "metadata_json STRING, "
        "last_synced_at STRING, "
        "source_version INT64"
        ");"
    )


def build_relationship_table_ddl(
    rel_type: str, from_label: str, to_label: str
) -> str:
    if rel_type not in RELATIONSHIP_TYPES:
        raise ValueError(f"Unsupported relationship type: {rel_type}")
    return (
        f"CREATE REL TABLE IF NOT EXISTS {rel_type} ("
        f"FROM {from_label} TO {to_label}, "
        "event_id STRING, "
        "weight DOUBLE, "
        "metadata_json STRING, "
        "last_synced_at STRING"
        ");"
    )


CANONICAL_REL_PAIRS: Final[tuple[tuple[str, str, str], ...]] = (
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
)


def get_bootstrap_cypher_statements() -> list[str]:
    stmts = [build_node_table_ddl(label) for label in NODE_LABELS]
    for rel_type, src, dst in CANONICAL_REL_PAIRS:
        stmts.append(build_relationship_table_ddl(rel_type, src, dst))
    return stmts
