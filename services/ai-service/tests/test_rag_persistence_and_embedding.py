"""Unit tests for G-01 (durable RAG persistence across restart) and G-02 (honest embedding identity)."""
from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "services" / "ai-service"))

from rag.chunker import EMBEDDING_MODE, EMBEDDING_MODEL
from rag.document_engine import RagDocumentStore
from rag.persistence import SqliteRagRepository, create_rag_repository


class TestRagPersistenceAndEmbedding(unittest.TestCase):
    def test_honest_embedding_identity_is_lexical_hash(self) -> None:
        self.assertEqual(EMBEDDING_MODEL, "lexical-hash-v1")
        self.assertEqual(EMBEDDING_MODE, "lexical-hash")
        self.assertNotEqual(EMBEDDING_MODEL, "elastic/multilingual-e5-small")

    def test_rag_store_survives_full_restart_and_preserves_verification_and_supersede(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db_path = f"{tmp}/rag.db"
            repo1 = SqliteRagRepository(db_path)
            store1 = RagDocumentStore(repository=repo1)
            self.assertEqual(store1.persistence_backend, "sqlite-durable")

            v1 = store1.ingest_document(
                file_name="teklif.txt", mime_type="text/plain",
                raw_text="PP001 ; Çelik Levha ; 1000 TRY", scope_id="scope-a",
                allowed_roles=["procurement_manager", "admin"], source_version=1,
            )
            v2 = store1.ingest_document(
                file_name="teklif.txt", mime_type="text/plain",
                raw_text="PP001 ; Çelik Levha ; 1250 TRY", scope_id="scope-a",
                allowed_roles=["procurement_manager", "admin"], source_version=2,
            )
            store1.verify_document(v2["id"], "VERIFIED")
            self.assertEqual(v2["embeddingModel"], "lexical-hash-v1")
            self.assertEqual(v2["embeddingMode"], "lexical-hash")
            repo1.close()

            # Simulate complete process restart with fresh repository and store
            repo2 = SqliteRagRepository(db_path)
            store2 = RagDocumentStore(repository=repo2)
            docs = store2.list_documents(scope_id="scope-a", role="procurement_manager")
            self.assertEqual(len(docs), 2)
            self.assertTrue(store2._documents[v1["id"]]["superseded"])
            self.assertEqual(store2._documents[v2["id"]]["verificationStatus"], "VERIFIED")

            # Cross-scope and unauthorized role stay blocked after restart
            self.assertEqual(store2.search("Çelik Levha", scope_id="scope-b", role="procurement_manager", verified_only=True), [])
            self.assertEqual(store2.search("Çelik Levha", scope_id="scope-a", role="viewer", verified_only=True), [])

            hits = store2.search("Çelik Levha", scope_id="scope-a", role="procurement_manager", verified_only=True)
            self.assertEqual(len(hits), 1)
            self.assertEqual(hits[0]["documentId"], v2["id"])
            self.assertEqual(hits[0]["embeddingModel"], "lexical-hash-v1")
            self.assertEqual(hits[0]["embeddingMode"], "lexical-hash")
            repo2.close()

    def test_rag_factory_fails_closed_when_sqlite_fallback_disabled(self) -> None:
        with patch.dict(os.environ, {"AI_ALLOW_SQLITE_FALLBACK": "false"}), patch("builtins.__import__", side_effect=ImportError("no psycopg")):
            with self.assertRaises(RuntimeError):
                create_rag_repository(database_url="postgresql://invalid:invalid@127.0.0.1:5433/siparis_ai")


if __name__ == "__main__":
    unittest.main()
