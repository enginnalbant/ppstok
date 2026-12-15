"""Provider-agnostic configuration for the Local AI Service (Phase 4 & 5)."""
from __future__ import annotations

from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

ProviderKind = Literal["ollama", "llama_cpp", "vllm", "openai_compatible"]


class AiServiceSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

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
    core_api_url: str = "http://core-api:8000"
    graph_service_url: str = "http://graph-service:8020"
    ai_tool_approval_required: bool = True
    ai_audit_enabled: bool = True
    ai_vision_enabled: bool = False
    ai_allowed_origins: str = "http://localhost:3000,http://localhost:4200,http://127.0.0.1:3000,http://127.0.0.1:4200"

    def resolve_allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.ai_allowed_origins.split(",") if origin.strip()]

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


settings = AiServiceSettings()
