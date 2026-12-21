from pydantic_settings import BaseSettings, SettingsConfigDict


class WorkerSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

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


settings = WorkerSettings()
