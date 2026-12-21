"""Wave D / Paket D2 Verification Tests (stdlib unittest — zero external deps).

Covers:
  1. Persistent ActionGatewayStore backed by SqliteGatewayRepository:
     - Survives full process restart (re-opening same SQLite DB).
     - Enforces append-only immutability triggers on ai_audit_logs.
     - Enforces separation of duties, module-level RBAC, and scope isolation.
  2. Scoped RBAC read-only AI tools (`tools/business_tools.py`):
     - Strict `inventoryScopeId` filtering across stocks/orders/accounts.
     - Finance module RBAC denial + immutable audit log emission.
  3. RAG authorization & freshness filters (`RagDocumentStore`):
     - Scope isolation, role allowlist (`allowedRoles`), version superseding,
       `expiresAt`, `max_age_hours`, and `verified_only` gating.
"""

from __future__ import annotations

import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "services" / "ai-service"))

from gateway.action_gateway import ActionGatewayStore
from gateway.persistence import SqliteGatewayRepository
from rag.document_engine import RagDocumentStore
from tools.business_tools import (
    AgentRuntimeContext,
    get_account_balances,
    get_open_purchase_orders,
    get_stock_summary,
)


class TestGatewayRagD2(unittest.TestCase):
    def test_persistent_action_gateway_survives_restart_and_enforces_audit_immutability(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db_path = f"{tmp}/gateway.db"
            repo1 = SqliteGatewayRepository(db_path)
            gw1 = ActionGatewayStore(repository=repo1)
            self.assertEqual(gw1.persistence_backend, "sqlite-durable")

            # Module-level RBAC: procurement_manager cannot call finance-only record_payment
            denied_mod = gw1.authorize_and_execute(
                user_id="proc_1",
                role="procurement_manager",
                session_id="s1",
                tool_name="record_payment",
                parameters={"amount": 5000},
                scope_id="scope-a",
            )
            self.assertFalse(denied_mod["allowed"])
            self.assertEqual(denied_mod["status"], "DENIED")

            # Valid procurement approval queued in scope-a
            queued = gw1.authorize_and_execute(
                user_id="proc_1",
                role="procurement_manager",
                session_id="s1",
                tool_name="approve_purchase_order",
                parameters={"productCode": "SAC-5MM", "quantity": 100, "amount": 45000},
                scope_id="scope-a",
            )
            self.assertTrue(queued["allowed"])
            self.assertEqual(queued["status"], "PENDING_APPROVAL")
            apr_id = queued["approval"]["id"]
            repo1.close()

            # Simulate service restart: new repo + new ActionGatewayStore reading same SQLite DB
            repo2 = SqliteGatewayRepository(db_path)
            gw2 = ActionGatewayStore(repository=repo2)
            persisted = gw2.list_approvals(scope_id="scope-a")
            self.assertEqual(len(persisted), 1)
            self.assertEqual(persisted[0]["id"], apr_id)
            self.assertEqual(gw2.list_approvals(scope_id="scope-b"), [])

            # Separation of duties: requester cannot self-approve (non-admin)
            with self.assertRaises(PermissionError):
                gw2.decide_approval(apr_id, "APPROVED", "proc_1", "procurement_manager", scope_id="scope-a")

            # Cross-scope decision blocked
            with self.assertRaises(PermissionError):
                gw2.decide_approval(apr_id, "APPROVED", "proc_2", "procurement_manager", scope_id="scope-b")

            # Second manager in same scope approves cleanly
            decided = gw2.decide_approval(
                apr_id, "APPROVED", "proc_2", "procurement_manager", scope_id="scope-a", decision_note="OK"
            )
            self.assertEqual(decided["status"], "APPROVED")
            self.assertEqual(decided["decidedBy"], "proc_2")

            # Immutable audit log check: UPDATE and DELETE must raise IntegrityError
            logs = gw2.list_audit_logs(scope_id="scope-a")
            self.assertGreaterEqual(len(logs), 3)
            with self.assertRaises(sqlite3.IntegrityError):
                repo2._conn.execute("UPDATE ai_audit_logs SET result_summary = 'tampered'")
            with self.assertRaises(sqlite3.IntegrityError):
                repo2._conn.execute("DELETE FROM ai_audit_logs")
            repo2.close()

    def test_scoped_read_only_tools_enforce_scope_isolation_and_audit_trail(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            repo = SqliteGatewayRepository(f"{tmp}/tools.db")
            gw = ActionGatewayStore(repository=repo)
            snapshot = {
                "stocks": [
                    {"productCode": "A-100", "productName": "Scope A Sac", "quantity": 2, "safetyStock": 10, "inventoryScopeId": "scope-a"},
                    {"productCode": "B-200", "productName": "Scope B Sac", "quantity": 1, "safetyStock": 10, "inventoryScopeId": "scope-b"},
                ],
                "orders": [
                    {"orderNo": "SIP-A1", "status": "Yolda", "inventoryScopeId": "scope-a"},
                    {"orderNo": "SIP-B1", "status": "Yolda", "inventoryScopeId": "scope-b"},
                ],
                "accounts": [
                    {"cariId": "c_a", "balance": 12000, "inventoryScopeId": "scope-a"},
                    {"cariId": "c_b", "balance": 99000, "inventoryScopeId": "scope-b"},
                ],
            }

            viewer_ctx = AgentRuntimeContext(
                user_id="usr_viewer", session_id="sess_1", correlation_id="corr_v1",
                role="viewer", scope_id="scope-a", permissions={"READ"}, live_snapshot=snapshot, gateway=gw,
            )
            stock_res = get_stock_summary(viewer_ctx)
            self.assertEqual(stock_res["totalCount"], 1)
            self.assertEqual(stock_res["criticalItems"][0]["productCode"], "A-100")

            po_res = get_open_purchase_orders(viewer_ctx)
            self.assertEqual(po_res["openOrderCount"], 1)
            self.assertEqual(po_res["orders"][0]["orderNo"], "SIP-A1")

            # Viewer cannot read sensitive account balances -> PermissionError + DENIED audit log
            with self.assertRaises(PermissionError):
                get_account_balances(viewer_ctx)

            fin_ctx = AgentRuntimeContext(
                user_id="usr_fin", session_id="sess_2", correlation_id="corr_f1",
                role="finance_manager", scope_id="scope-a", permissions={"READ", "DRAFT"}, live_snapshot=snapshot, gateway=gw,
            )
            acct_res = get_account_balances(fin_ctx)
            self.assertEqual(acct_res["accountCount"], 1)
            self.assertEqual(acct_res["accounts"][0]["cariId"], "c_a")

            audits = gw.list_audit_logs(scope_id="scope-a")
            self.assertTrue(any(a["toolName"] == "get_account_balance" and a["approvalStatus"] == "DENIED" for a in audits))
            self.assertTrue(any(a["toolName"] == "get_account_balance" and a["approvalStatus"] == "NOT_REQUIRED" for a in audits))
            repo.close()

    def test_rag_scope_role_freshness_and_version_superseding_filters(self) -> None:
        rag = RagDocumentStore()
        old_v1 = rag.ingest_document(
            file_name="fiyat_listesi.txt",
            mime_type="text/plain",
            raw_text="PP001298 ; 5MM SAC LEVHA ; 3900 TRY",
            scope_id="scope-a",
            allowed_roles=["procurement_manager", "finance_manager", "admin"],
            source_version=1,
            created_at="2026-12-10T08:00:00Z",
        )
        new_v2 = rag.ingest_document(
            file_name="fiyat_listesi.txt",
            mime_type="text/plain",
            raw_text="PP001298 ; 5MM SAC LEVHA ; 4280 TRY",
            scope_id="scope-a",
            allowed_roles=["finance_manager", "admin"],
            source_version=2,
            created_at="2026-12-18T06:00:00Z",
        )
        other_scope = rag.ingest_document(
            file_name="scope_b_gizli.txt",
            mime_type="text/plain",
            raw_text="PP001298 ; 5MM SAC LEVHA ; 1111 TRY",
            scope_id="scope-b",
            allowed_roles=["viewer", "finance_manager", "admin"],
            source_version=1,
            created_at="2026-12-18T06:00:00Z",
        )
        expired_doc = rag.ingest_document(
            file_name="eski_kampanya.txt",
            mime_type="text/plain",
            raw_text="PP001298 ; 5MM SAC LEVHA ; 2500 TRY",
            scope_id="scope-a",
            allowed_roles=["finance_manager", "admin"],
            source_version=1,
            expires_at="2026-12-17T00:00:00Z",
            created_at="2026-12-16T06:00:00Z",
        )
        rag.verify_document(new_v2["id"], "VERIFIED")
        rag.verify_document(other_scope["id"], "VERIFIED")
        rag.verify_document(expired_doc["id"], "VERIFIED")

        # Superseded v1 automatically excluded
        self.assertTrue(rag._documents[old_v1["id"]]["superseded"])

        # Viewer in scope-a sees ZERO finance-restricted hits
        viewer_hits = rag.search("5MM SAC LEVHA", scope_id="scope-a", role="viewer", verified_only=True, now_iso="2026-12-18T08:00:00Z")
        self.assertEqual(viewer_hits, [])

        # Finance manager in scope-a sees ONLY fresh non-expired v2 from scope-a
        fin_hits = rag.search("5MM SAC LEVHA", scope_id="scope-a", role="finance_manager", verified_only=True, max_age_hours=24, now_iso="2026-12-18T08:00:00Z")
        self.assertEqual(len(fin_hits), 1)
        self.assertEqual(fin_hits[0]["documentId"], new_v2["id"])
        self.assertEqual(fin_hits[0]["sourceVersion"], 2)

        # Freshness cut-off excludes doc older than 1 hour
        stale_hits = rag.search("5MM SAC LEVHA", scope_id="scope-a", role="finance_manager", verified_only=True, max_age_hours=1, now_iso="2026-12-18T08:00:00Z")
        self.assertEqual(stale_hits, [])


if __name__ == "__main__":
    unittest.main()
