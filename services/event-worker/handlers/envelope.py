"""Versioned Outbox Event Envelope Normalizer & Validator (Wave D / Paket D1).

Accepts both Firestore camelCase documents (`integrationOutbox`) and PostgreSQL
snake_case rows (`integration_outbox`), validates schema version and required
fields, and raises `PermanentEnvelopeError` for poison/malformed messages so
they are routed directly to DEAD_LETTER without burning retry cycles.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

SUPPORTED_ENVELOPE_VERSIONS: frozenset[int] = frozenset({1})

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

SUPPORTED_AGGREGATE_TYPES: frozenset[str] = frozenset({
    "Product",
    "StockItem",
    "StockMovement",
    "PurchaseRequest",
    "SupplierQuote",
    "PurchaseOrder",
    "SubcontractOrder",
    "CurrentAccount",
    "Invoice",
    "Payment",
})

SUPPORTED_SOURCE_SYSTEMS: frozenset[str] = frozenset({
    "CORE_FIRESTORE",
    "CORE_POSTGRES",
})


class PermanentEnvelopeError(ValueError):
    """Non-retryable schema/contract error; worker routes immediately to DLQ."""


def _pick(raw: dict[str, Any], *keys: str, default: Any = None) -> Any:
    for key in keys:
        if key in raw and raw[key] is not None:
            return raw[key]
    return default


def _require_str(raw: dict[str, Any], label: str, *keys: str, max_len: int = 160) -> str:
    val = _pick(raw, *keys)
    if not isinstance(val, str) or not val.strip():
        raise PermanentEnvelopeError(f"Missing or invalid required field: {label}")
    cleaned = val.strip()
    if len(cleaned) > max_len:
        raise PermanentEnvelopeError(f"Field {label} exceeds max length {max_len}")
    return cleaned


def _require_positive_int(raw: dict[str, Any], label: str, *keys: str, default: int | None = None) -> int:
    val = _pick(raw, *keys, default=default)
    if isinstance(val, bool) or not isinstance(val, int) or val < 1:
        raise PermanentEnvelopeError(f"Field {label} must be a positive integer, got: {val!r}")
    return val


def extract_stock_quantity(payload: dict[str, Any]) -> float:
    for key in ("movementQty", "quantityDelta", "quantity"):
        val = payload.get(key)
        if val is not None and not isinstance(val, bool):
            try:
                num = float(val)
                return num
            except (TypeError, ValueError) as exc:
                raise PermanentEnvelopeError(f"Invalid numeric stock payload field {key}: {val!r}") from exc
    return 0.0


def normalize_outbox_envelope(raw: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise PermanentEnvelopeError("Outbox envelope must be a JSON object")

    event_version = _require_positive_int(raw, "event_version", "event_version", "eventVersion", default=1)
    if event_version not in SUPPORTED_ENVELOPE_VERSIONS:
        raise PermanentEnvelopeError(f"Unsupported event_version: {event_version}")

    event_id = _require_str(raw, "event_id", "event_id", "eventId", "id", max_len=128)
    event_type = _require_str(raw, "event_type", "event_type", "eventType", max_len=64)
    if event_type not in SUPPORTED_EVENT_TYPES:
        raise PermanentEnvelopeError(f"Unknown outbox event_type: {event_type}")

    aggregate_type = _require_str(raw, "aggregate_type", "aggregate_type", "aggregateType", max_len=64)
    if aggregate_type not in SUPPORTED_AGGREGATE_TYPES:
        raise PermanentEnvelopeError(f"Unknown aggregate_type: {aggregate_type}")

    aggregate_id = _require_str(raw, "aggregate_id", "aggregate_id", "aggregateId", max_len=128)
    source_system = str(_pick(raw, "source_system", "sourceSystem", default="CORE_FIRESTORE")).strip()
    if source_system not in SUPPORTED_SOURCE_SYSTEMS:
        raise PermanentEnvelopeError(f"Unsupported source_system: {source_system}")

    source_version = _require_positive_int(raw, "source_version", "source_version", "sourceVersion")
    idempotency_key = _require_str(raw, "idempotency_key", "idempotency_key", "idempotencyKey", max_len=160)
    correlation_id = _require_str(raw, "correlation_id", "correlation_id", "correlationId", max_len=128)
    actor = _require_str(raw, "actor", "actor", max_len=120)

    payload = raw.get("payload")
    if not isinstance(payload, dict):
        raise PermanentEnvelopeError("Outbox payload must be a JSON object")

    raw_occurred = _pick(raw, "occurred_at", "occurredAt")
    if isinstance(raw_occurred, datetime):
        occurred_at = raw_occurred.astimezone(timezone.utc).isoformat()
    elif isinstance(raw_occurred, str) and raw_occurred.strip():
        occurred_at = raw_occurred.strip()[:64]
    else:
        occurred_at = datetime.now(timezone.utc).isoformat()

    attempt_raw = _pick(raw, "attempt_count", "attemptCount", default=0)
    attempt_count = int(attempt_raw) if isinstance(attempt_raw, int) and not isinstance(attempt_raw, bool) and attempt_raw >= 0 else 0

    return {
        "event_version": event_version,
        "event_id": event_id,
        "event_type": event_type,
        "aggregate_type": aggregate_type,
        "aggregate_id": aggregate_id,
        "source_system": source_system,
        "source_version": source_version,
        "idempotency_key": idempotency_key,
        "correlation_id": correlation_id,
        "actor": actor,
        "payload": dict(payload),
        "occurred_at": occurred_at,
        "attempt_count": attempt_count,
    }
