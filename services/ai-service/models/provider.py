"""Model-agnostic inference provider layer (Ollama, llama.cpp, vLLM, OpenAI-compatible)."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol

import httpx

from config import ProviderKind, settings


@dataclass(frozen=True)
class ProviderHealth:
    provider: ProviderKind
    base_url: str
    reachable: bool
    available_models: list[str]
    error: str | None = None


class ModelProvider(Protocol):
    provider_id: ProviderKind
    base_url: str
    model_name: str

    async def check_health(self) -> ProviderHealth: ...
    def get_openai_connection(self) -> dict[str, str]: ...


class OpenAICompatibleLocalProvider:
    """Connects to any OpenAI-compatible local server (Ollama, llama.cpp, vLLM, LM Studio)."""

    def __init__(
        self,
        provider_id: ProviderKind | None = None,
        model_name: str | None = None,
        base_url: str | None = None,
    ) -> None:
        self.provider_id: ProviderKind = provider_id or settings.ai_provider
        self.model_name: str = model_name or settings.ai_model
        self.base_url: str = (base_url or settings.resolve_base_url(self.provider_id)).rstrip("/")

    def get_openai_connection(self) -> dict[str, str]:
        return {
            "base_url": self.base_url,
            "api_key": settings.local_api_key,
            "model_name": self.model_name,
        }

    async def check_health(self) -> ProviderHealth:
        models_url = f"{self.base_url}/models"
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(models_url)
                resp.raise_for_status()
                payload: dict[str, Any] = resp.json()
                raw_items = payload.get("data", []) if isinstance(payload, dict) else []
                models = [str(item.get("id")) for item in raw_items if isinstance(item, dict) and item.get("id")]
                return ProviderHealth(
                    provider=self.provider_id,
                    base_url=self.base_url,
                    reachable=True,
                    available_models=models,
                )
        except Exception as exc:  # noqa: BLE001
            return ProviderHealth(
                provider=self.provider_id,
                base_url=self.base_url,
                reachable=False,
                available_models=[],
                error=str(exc),
            )


def create_model_provider(
    provider_id: ProviderKind | None = None,
    model_name: str | None = None,
    base_url: str | None = None,
) -> OpenAICompatibleLocalProvider:
    return OpenAICompatibleLocalProvider(
        provider_id=provider_id,
        model_name=model_name,
        base_url=base_url,
    )
