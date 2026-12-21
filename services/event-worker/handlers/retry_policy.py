"""Exponential Backoff & Dead-Letter Queue Policy (Wave D / Paket D1)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from handlers.envelope import PermanentEnvelopeError


@dataclass(frozen=True)
class FailureDecision:
    next_status: str          # 'FAILED' | 'DEAD_LETTER'
    failure_category: str     # 'TRANSIENT_RETRY' | 'RETRY_EXHAUSTED' | 'PERMANENT_VALIDATION'
    backoff_seconds: float | None
    next_attempt_at: datetime | None


def compute_backoff_seconds(
    attempt_count: int,
    base_seconds: float = 2.0,
    max_seconds: float = 300.0,
) -> float:
    safe_attempt = max(1, int(attempt_count))
    delay = float(base_seconds) * (2 ** (safe_attempt - 1))
    return float(min(max_seconds, max(base_seconds, delay)))


def classify_failure(
    exc: Exception,
    attempt_count: int,
    max_attempts: int,
    *,
    now: datetime | None = None,
    base_seconds: float = 2.0,
    max_seconds: float = 300.0,
) -> FailureDecision:
    ts = now or datetime.now(timezone.utc)
    if isinstance(exc, PermanentEnvelopeError):
        return FailureDecision(
            next_status="DEAD_LETTER",
            failure_category="PERMANENT_VALIDATION",
            backoff_seconds=None,
            next_attempt_at=None,
        )
    if attempt_count >= max_attempts:
        return FailureDecision(
            next_status="DEAD_LETTER",
            failure_category="RETRY_EXHAUSTED",
            backoff_seconds=None,
            next_attempt_at=None,
        )
    delay = compute_backoff_seconds(attempt_count, base_seconds=base_seconds, max_seconds=max_seconds)
    return FailureDecision(
        next_status="FAILED",
        failure_category="TRANSIENT_RETRY",
        backoff_seconds=delay,
        next_attempt_at=ts + timedelta(seconds=delay),
    )
