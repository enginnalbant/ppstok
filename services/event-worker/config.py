"""Typed configuration & startup validation for Event Worker (Doc 15)."""
from __future__ import annotations

from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

AppEnv = Literal["local", "test", "ci", "staging", "production"]


class WorkerSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: AppEnv = "local"
    commit_sha: str = "dev"
    core_database_url: str = "postgresql://core_app_user:changeme@core-postgres:5432/siparis_core"
    ai_database_url: str = "postgresql://ai_service_user:changeme@ai-postgres:5432/siparis_ai"
    graph_api_url: str = "http://graph-service:8020"
    outbox_poll_interval_seconds: float = 2.0
    outbox_batch_size: int = 25
    outbox_max_attempts: int = 10
    outbox_backoff_base_seconds: float = 2.0
    outbox_backoff_max_seconds: float = 300.0
    firestore_project_id: str = ""
    firestore_database_id: str = "(default)"

    def validate_startup(self) -> None:
        if self.outbox_poll_interval_seconds <= 0:
            raise ValueError("outbox_poll_interval_seconds must be > 0")
        if not (1 <= self.outbox_batch_size <= 1000):
            raise ValueError("outbox_batch_size must be in [1, 1000]")
        if not (1 <= self.outbox_max_attempts <= 100):
            raise ValueError("outbox_max_attempts must be in [1, 100]")
        if self.app_env == "production":
            if "changeme" in self.core_database_url or "changeme" in self.ai_database_url:
                raise RuntimeError("Production worker forbids default 'changeme' DB credentials")


settings = WorkerSettings()
