"""Provider-agnostic configuration & startup validation for Local AI Service (Doc 15)."""
from __future__ import annotations

from typing import Any, Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

ProviderKind = Literal["ollama", "llama_cpp", "vllm", "openai_compatible"]
AppEnv = Literal["local", "test", "ci", "staging", "production"]


class AiServiceSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: AppEnv = "local"
    commit_sha: str = "dev"
    ai_provider: ProviderKind = "ollama"
    ai_model: str = "qwen3.5:4b"
    ai_model_context_length: int = 8192
    ai_temperature: float = 0.2

    # OpenAI-compatible local inference base URLs (no paid cloud API required)
    ollama_base_url: str = "http://host.docker.internal:11434/v1"
    llama_cpp_base_url: str = "http://host.docker.internal:8080/v1"
    vllm_base_url: str = "http://host.docker.internal:8000/v1"
    openai_compatible_base_url: str = "http://host.docker.internal:1234/v1"
    local_api_key: str = "local-no-key-required"

    ai_database_url: str = ""
    ai_allow_sqlite_fallback: bool = True
    gateway_sqlite_path: str = "/tmp/siparis_ai_gateway.db"
    rag_sqlite_path: str = "/tmp/siparis_ai_rag.db"
    core_api_url: str = "http://core-api:8000"
    graph_service_url: str = "http://graph-service:8020"
    cors_origins: str = "http://localhost:3000,http://localhost:4200,http://127.0.0.1:3000,http://127.0.0.1:4200"
    ai_tool_approval_required: bool = True
    ai_audit_enabled: bool = True

    def resolve_base_url(self, provider: ProviderKind | None = None) -> str:
        chosen = provider or self.ai_provider
        mapping = {
            "ollama": self.ollama_base_url,
            "llama_cpp": self.llama_cpp_base_url,
            "vllm": self.vllm_base_url,
            "openai_compatible": self.openai_compatible_base_url,
        }
        url = mapping[chosen].rstrip("/")
        return url if url.endswith("/v1") else f"{url}/v1"

    def validate_startup(self) -> None:
        from config_validation import validate_ai_settings
        validate_ai_settings(self)

    def redacted_summary(self) -> dict[str, Any]:
        from config_validation import build_redacted_summary
        return build_redacted_summary(self)


settings = AiServiceSettings()
