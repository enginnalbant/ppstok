"""Provider circuit breaker & capability/residency failover guard (Intelligence Spec 04 §3 & §5)."""
from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Literal

ProviderState = Literal["READY", "DEGRADED", "UNAVAILABLE", "DISABLED"]


@dataclass
class ProviderCapabilities:
    provider_id: str
    is_local: bool = True
    supports_vision: bool = False
    supports_tools: bool = True


class ProviderCircuitBreaker:
    def __init__(self, *, failure_threshold: int = 3, cooldown_seconds: float = 30.0, enabled: bool = True) -> None:
        self._failure_threshold = max(1, failure_threshold)
        self._cooldown_seconds = max(1.0, cooldown_seconds)
        self._enabled = enabled
        self._failures = 0
        self._opened_at: float | None = None

    @property
    def state(self) -> ProviderState:
        if not self._enabled:
            return "DISABLED"
        if self._opened_at is not None:
            if time.monotonic() - self._opened_at < self._cooldown_seconds:
                return "UNAVAILABLE"
            return "DEGRADED"
        return "DEGRADED" if self._failures > 0 else "READY"

    def allow_request(self) -> bool:
        return self.state != "UNAVAILABLE" and self.state != "DISABLED"

    def record_success(self) -> None:
        self._failures = 0
        self._opened_at = None

    def record_failure(self) -> None:
        self._failures += 1
        if self._failures >= self._failure_threshold:
            self._opened_at = time.monotonic()


def check_failover_allowed(
    target: ProviderCapabilities,
    *,
    requires_vision: bool = False,
    local_only_policy: bool = True,
) -> tuple[bool, str | None]:
    if local_only_policy and not target.is_local:
        return False, f"local-only privacy policy blocks remote provider '{target.provider_id}'"
    if requires_vision and not target.supports_vision:
        return False, f"vision request cannot fail over to text-only provider '{target.provider_id}'"
    return True, None
