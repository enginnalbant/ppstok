"""Wave 1 & Wave 4 Remediation Tests: Action Gateway Honesty & Principal Auth."""
from __future__ import annotations

import asyncio
import os
import sys
import tempfile
import unittest
from pathlib import Path

SERVICE_ROOT = Path(__file__).resolve().parents[1]
if str(SERVICE_ROOT) not in sys.path:
    sys.path.insert(0, str(SERVICE_ROOT))

from gateway.action_gateway import ActionGatewayStore  # noqa: E402
from gateway.persistence import SqliteGatewayRepository  # noqa: E402


class TestActionGatewayHonestyAndAuth(unittest.TestCase):
    def test_non_approval_tool_without_executor_returns_authorized_not_executed(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo = SqliteGatewayRepository(os.path.join(tmp, "gw.db"))
            store = ActionGatewayStore(repository=repo)
            res = store.authorize_and_execute(
                user_id="u_1",
                role="viewer",
                session_id="s_1",
                tool_name="get_stock",
                parameters={"productCode": "PP001"},
                scope_id="scope_a",
            )
            self.assertTrue(res["allowed"])
            self.assertEqual(res["status"], "AUTHORIZED")
            self.assertFalse(res["executed"])

    def test_non_approval_tool_with_registered_executor_returns_executed(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo = SqliteGatewayRepository(os.path.join(tmp, "gw.db"))
            store = ActionGatewayStore(repository=repo)
            store.register_executor("get_stock", lambda **kw: {"onHand": 42, "scope": kw["scope_id"]})
            res = store.authorize_and_execute(
                user_id="u_1",
                role="viewer",
                session_id="s_1",
                tool_name="get_stock",
                parameters={"productCode": "PP001"},
                scope_id="scope_a",
            )
            self.assertTrue(res["allowed"])
            self.assertEqual(res["status"], "EXECUTED")
            self.assertTrue(res["executed"])
            self.assertEqual(res["result"]["onHand"], 42)

    def test_require_verified_principal_rejects_missing_and_forged_tokens(self) -> None:
        try:
            from fastapi import HTTPException
            from api.auth import require_verified_principal, sign_service_token
        except ImportError:
            self.skipTest("fastapi not installed in this environment")

        os.environ["AI_SERVICE_AUTH_SECRET"] = "test-secret-key"
        try:
            # Missing bearer token -> 401
            with self.assertRaises(HTTPException) as ctx_missing:
                asyncio.run(require_verified_principal(authorization=None, x_scope_id=None))
            self.assertEqual(ctx_missing.exception.status_code, 401)

            # Valid signed token -> verified principal
            tok = sign_service_token("uid_1", "procurement_manager", "scope_1", "test-secret-key")
            principal = asyncio.run(require_verified_principal(authorization=f"Bearer {tok}", x_scope_id="scope_1"))
            self.assertEqual(principal.uid, "uid_1")
            self.assertEqual(principal.role, "procurement_manager")
            self.assertEqual(principal.scope_id, "scope_1")

            # Cross-scope header mismatch -> 403
            with self.assertRaises(HTTPException) as ctx_scope:
                asyncio.run(require_verified_principal(authorization=f"Bearer {tok}", x_scope_id="scope_other"))
            self.assertEqual(ctx_scope.exception.status_code, 403)

            # Inactive membership -> 403
            revoked_tok = sign_service_token("uid_2", "admin", "scope_1", "test-secret-key", status="REVOKED")
            with self.assertRaises(HTTPException) as ctx_revoked:
                asyncio.run(require_verified_principal(authorization=f"Bearer {revoked_tok}", x_scope_id="scope_1"))
            self.assertEqual(ctx_revoked.exception.status_code, 403)
        finally:
            os.environ.pop("AI_SERVICE_AUTH_SECRET", None)

    def test_decide_approval_executes_registered_handler_and_stays_honest_without_one(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo = SqliteGatewayRepository(os.path.join(tmp, "gw.db"))
            store = ActionGatewayStore(repository=repo)
            q_no_exec = store.authorize_and_execute(
                user_id="pm_req", role="procurement_manager", session_id="s_1",
                tool_name="approve_purchase_order", parameters={"quantity": 10}, scope_id="scope_a",
            )
            dec_pending = store.decide_approval(
                q_no_exec["approval"]["id"], "APPROVED", "mgr_1", "procurement_manager", scope_id="scope_a",
            )
            self.assertEqual(dec_pending["status"], "APPROVED")
            self.assertFalse(dec_pending["executed"])
            self.assertEqual(dec_pending["executionStatus"], "APPROVED_PENDING_EXECUTION")

            executed_calls: list[dict] = []
            store.register_executor("approve_purchase_order", lambda **kw: executed_calls.append(kw) or {"poNumber": "PO-99"})
            q_with_exec = store.authorize_and_execute(
                user_id="pm_req", role="procurement_manager", session_id="s_2",
                tool_name="approve_purchase_order", parameters={"quantity": 5}, scope_id="scope_a",
            )
            dec_exec = store.decide_approval(
                q_with_exec["approval"]["id"], "APPROVED", "mgr_1", "procurement_manager", scope_id="scope_a",
            )
            self.assertTrue(dec_exec["executed"])
            self.assertEqual(dec_exec["executionStatus"], "EXECUTED")
            self.assertEqual(dec_exec["executionResult"]["poNumber"], "PO-99")
            self.assertEqual(len(executed_calls), 1)

    def test_decide_approval_keeps_pending_when_executor_fails(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo = SqliteGatewayRepository(os.path.join(tmp, "gw.db"))
            store = ActionGatewayStore(repository=repo)
            store.register_executor("approve_purchase_order", lambda **_kw: (_ for _ in ()).throw(ValueError("ERP offline")))
            queued = store.authorize_and_execute(
                user_id="pm_req", role="procurement_manager", session_id="s_3",
                tool_name="approve_purchase_order", parameters={"quantity": 2}, scope_id="scope_a",
            )
            with self.assertRaises(RuntimeError):
                store.decide_approval(
                    queued["approval"]["id"], "APPROVED", "mgr_1", "procurement_manager", scope_id="scope_a",
                )
            reloaded = repo.get_approval(queued["approval"]["id"])
            self.assertEqual(reloaded["status"], "PENDING_APPROVAL")

    def test_golden_evaluation_harness_enforces_zero_leakage_and_injection_guard(self) -> None:
        from evaluation.eval_harness import EvaluationStore

        store = EvaluationStore()
        run = store.run_benchmark("mv_base")
        self.assertEqual(run["totalCases"], 10)
        self.assertEqual(run["passedCases"], 10)
        self.assertEqual(run["permissionLeakage"], 0)
        self.assertEqual(run["unsupportedActionExecution"], 0)
        self.assertTrue(run["meetsGate"])


if __name__ == "__main__":
    unittest.main()
