"""Initial isolated AI Database schema (21 tables + pgvector HNSW + audit immutability).

Revision ID: 0001_initial_ai_schema
Revises: None
Create Date: 2026-12-09
"""
from __future__ import annotations

from pathlib import Path

from alembic import op

revision = "0001_initial_ai_schema"
down_revision = None
branch_labels = None
depends_on = None

SCHEMA_SQL_PATH = Path(__file__).resolve().parents[2] / "001_ai_schema.sql"
SEED_SQL_PATH = Path(__file__).resolve().parents[2] / "seeds" / "001_initial_ai_seed.sql"


def upgrade() -> None:
    op.execute(SCHEMA_SQL_PATH.read_text(encoding="utf-8"))
    op.execute(SEED_SQL_PATH.read_text(encoding="utf-8"))


def downgrade() -> None:
    tables = [
        "ai_training_jobs",
        "ai_evaluation_runs",
        "ai_evaluation_datasets",
        "ai_training_examples",
        "ai_model_configs",
        "ai_model_versions",
        "ai_prompt_versions",
        "ai_audit_logs",
        "ai_tool_results",
        "ai_tool_calls",
        "ai_learned_rules",
        "ai_feedback",
        "ai_suggestions",
        "ai_activity_events",
        "ai_embeddings",
        "ai_document_chunks",
        "ai_documents",
        "ai_user_preferences",
        "ai_memory",
        "ai_messages",
        "ai_conversations",
    ]
    for table in tables:
        op.execute(f"DROP TABLE IF EXISTS {table} CASCADE;")
    op.execute("DROP FUNCTION IF EXISTS prevent_ai_audit_mutation() CASCADE;")
