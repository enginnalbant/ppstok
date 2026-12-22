"""Unit tests for Intelligence Specs 04 (circuit breaker/failover) & 06 (approval hash binding)."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "services" / "ai-service"))

from gateway.approval_hash import compute_approval_param_hash, verify_approval_binding
from models.circuit_breaker import ProviderCapabilities, ProviderCircuitBreaker, check_failover_allowed


class TestIntelligenceGuardrails(unittest.TestCase):
    def test_circuit_breaker_transitions_and_blocks_when_open(self) -> None:
        cb = ProviderCircuitBreaker(failure_threshold=2, cooldown_seconds=60.0)
        self.assertEqual(cb.state, "READY")
        self.assertTrue(cb.allow_request())
        cb.record_failure()
        self.assertEqual(cb.state, "DEGRADED")
        cb.record_failure()
        self.assertEqual(cb.state, "UNAVAILABLE")
        self.assertFalse(cb.allow_request())
        cb.record_success()
        self.assertEqual(cb.state, "READY")

    def test_failover_blocks_remote_for_local_only_and_text_only_for_vision(self) -> None:
        remote = ProviderCapabilities(provider_id="cloud-llm", is_local=False, supports_vision=True)
        ok, reason = check_failover_allowed(remote, local_only_policy=True)
        self.assertFalse(ok)
        self.assertIn("local-only", reason or "")

        text_local = ProviderCapabilities(provider_id="ollama-text", is_local=True, supports_vision=False)
        ok_vis, reason_vis = check_failover_allowed(text_local, requires_vision=True, local_only_policy=True)
        self.assertFalse(ok_vis)
        self.assertIn("vision", reason_vis or "")

        vision_local = ProviderCapabilities(provider_id="ollama-vl", is_local=True, supports_vision=True)
        self.assertEqual(check_failover_allowed(vision_local, requires_vision=True, local_only_policy=True), (True, None))

    def test_approval_param_hash_binding_detects_any_mutation(self) -> None:
        h1 = compute_approval_param_hash("approve_purchase_order", "scope-a", {"qty": 10, "code": "SAC-5"})
        h2 = compute_approval_param_hash("approve_purchase_order", "scope-a", {"code": "SAC-5", "qty": 10})
        self.assertEqual(h1, h2)

        record = {"toolName": "approve_purchase_order", "scopeId": "scope-a", "parameters": {"qty": 10, "code": "SAC-5"}, "approvedParamHash": h1}
        self.assertEqual(verify_approval_binding(record, "approve_purchase_order", "scope-a", {"code": "SAC-5", "qty": 10}), (True, None))

        ok_qty, _ = verify_approval_binding(record, "approve_purchase_order", "scope-a", {"code": "SAC-5", "qty": 11})
        self.assertFalse(ok_qty)
        ok_scope, _ = verify_approval_binding(record, "approve_purchase_order", "scope-b", {"code": "SAC-5", "qty": 10})
        self.assertFalse(ok_scope)


if __name__ == "__main__":
    unittest.main()
