"""Unit tests for Docs 12 & 15: secret redaction, JSON logs, runtime meta, and config startup validation."""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "services" / "ai-service"))

from api.observability import build_runtime_meta, format_json_log, make_correlation_id, redact_value
from config_validation import build_redacted_summary, validate_ai_settings


class TestObservabilityAndConfig(unittest.TestCase):
    def test_secret_redaction_and_json_log_format(self) -> None:
        self.assertEqual(redact_value("api_token", "sk-secret"), "[REDACTED]")
        self.assertEqual(redact_value("password", "hunter2"), "[REDACTED]")
        self.assertEqual(redact_value("note", "Bearer eyJhbGciOiJIUzI1NiJ9.abc"), "Bearer [REDACTED]")
        self.assertEqual(make_correlation_id("corr_ext"), "corr_ext")
        self.assertTrue(make_correlation_id(None).startswith("corr_"))

        raw = format_json_log(
            "ai-service", "info", "Called with Bearer secret.tok.123",
            correlation_id="corr_abc", operation="rag_search",
            extra={"authorization": "Bearer xyz", "scopeId": "scope-a"},
        )
        parsed = json.loads(raw)
        self.assertEqual(parsed["correlationId"], "corr_abc")
        self.assertEqual(parsed["fields"]["authorization"], "[REDACTED]")
        self.assertEqual(parsed["fields"]["scopeId"], "scope-a")
        self.assertNotIn("secret.tok.123", parsed["message"])

    def test_runtime_meta_contains_required_signals(self) -> None:
        meta = build_runtime_meta("ai-service", "1.0.0", "postgres-durable/lexical-hash")
        for key in ("service", "version", "commitSha", "environment", "runtimeMode"):
            self.assertIn(key, meta)

    def test_production_config_fails_closed_on_sqlite_fallback_or_missing_pg(self) -> None:
        base = dict(
            app_env="production", commit_sha="abc", ai_provider="ollama", ai_model="qwen3.5:4b",
            ai_model_context_length=8192, ai_temperature=0.2, ai_tool_approval_required=True,
            ai_audit_enabled=True, local_api_key="secret-local",
        )
        with self.assertRaises(RuntimeError):
            validate_ai_settings(SimpleNamespace(**base, ai_allow_sqlite_fallback=True, ai_database_url="postgresql://u:p@db:5433/ai"))
        with self.assertRaises(RuntimeError):
            validate_ai_settings(SimpleNamespace(**base, ai_allow_sqlite_fallback=False, ai_database_url="sqlite:///tmp/bad.db"))

        good = SimpleNamespace(**base, ai_allow_sqlite_fallback=False, ai_database_url="postgresql://u:p@db:5433/ai")
        validate_ai_settings(good)
        self.assertEqual(build_redacted_summary(good)["localApiKey"], "[REDACTED]")


if __name__ == "__main__":
    unittest.main()
