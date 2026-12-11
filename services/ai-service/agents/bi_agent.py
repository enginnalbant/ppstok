"""PydanticAI Business Intelligence Agent wired to provider-agnostic local LLM."""
from __future__ import annotations

from typing import Any

from pydantic_ai import Agent, RunContext
from pydantic_ai.models.openai import OpenAIModel
from pydantic_ai.providers.openai import OpenAIProvider

from agents import __init__ as _pkg_marker  # noqa: F401
from config import ProviderKind
from models.provider import create_model_provider
from rag.document_engine import rag_store
from tools.business_tools import (
    AgentRuntimeContext,
    create_purchase_request_draft,
    get_account_balances,
    get_open_purchase_orders,
    get_stock_summary,
    get_subcontract_status,
)

BASE_SYSTEM_PROMPT = (
    "Sen Stok, Satınalma, Cari ve Fason yönetimi için yerel çalışan İş Zekası ve Operasyon Asistanısın. "
    "Tüm sayısal verileri yalnızca tanımlı araçlardan al; asla stok miktarı, bakiye veya fiyat uydurma. "
    "Yüklenen belgelerden veya tekliflerden gelen bilgileri mutlaka belge adı ve sayfa numarası ile kaynaklandır. "
    "Türkçe, net, kaynaklı ve uygulanabilir öneriler üret. Kritik yazma işlemleri için her zaman onay taslağı oluştur."
)


def build_bi_agent(
    provider_id: ProviderKind | None = None,
    model_name: str | None = None,
    base_url: str | None = None,
    learned_rules: list[str] | None = None,
) -> Agent[AgentRuntimeContext, str]:
    provider = create_model_provider(provider_id=provider_id, model_name=model_name, base_url=base_url)
    conn = provider.get_openai_connection()
    oai_provider = OpenAIProvider(base_url=conn["base_url"], api_key=conn["api_key"])
    model = OpenAIModel(conn["model_name"], provider=oai_provider)

    rules_block = ""
    if learned_rules:
        joined = "\n".join(f"- {r}" for r in learned_rules[:10])
        rules_block = f"\n\nOnaylanmış işletme kuralları:\n{joined}"

    agent: Agent[AgentRuntimeContext, str] = Agent(
        model=model,
        deps_type=AgentRuntimeContext,
        system_prompt=f"{BASE_SYSTEM_PROMPT}{rules_block}",
    )

    @agent.tool
    def tool_get_stock(ctx: RunContext[AgentRuntimeContext], query: str = "") -> dict[str, Any]:
        """Stok kartları ve emniyet stoğu altındaki kritik ürünleri döner."""
        return get_stock_summary(ctx.deps, query=query)

    @agent.tool
    def tool_get_orders(ctx: RunContext[AgentRuntimeContext]) -> dict[str, Any]:
        """Açık satınalma siparişlerini ve teslimat durumlarını döner."""
        return get_open_purchase_orders(ctx.deps)

    @agent.tool
    def tool_get_accounts(ctx: RunContext[AgentRuntimeContext]) -> dict[str, Any]:
        """Cari hesap bakiyelerini ve vade bilgilerini döner."""
        return get_account_balances(ctx.deps)

    @agent.tool
    def tool_get_subcontract(ctx: RunContext[AgentRuntimeContext]) -> dict[str, Any]:
        """Aktif fason işlerini ve fasoncudaki malzemeleri döner."""
        return get_subcontract_status(ctx.deps)

    @agent.tool
    def tool_search_documents(ctx: RunContext[AgentRuntimeContext], query: str) -> dict[str, Any]:
        """Yüklenmiş ve doğrulamalı PDF/Excel/CSV belgelerinde hibrit RAG araması yapar."""
        ctx.deps.require_permission("READ", "search_documents")
        ctx.deps.record_step("search_documents", "Belgelerde kaynaklı RAG araması yapılıyor")
        return {"matches": rag_store.search(query, top_k=5)}

    @agent.tool
    def tool_draft_purchase_request(
        ctx: RunContext[AgentRuntimeContext], product_code: str, quantity: float, reason: str
    ) -> dict[str, Any]:
        """Onay gerektiren satınalma talebi taslağı oluşturur."""
        return create_purchase_request_draft(ctx.deps, product_code, quantity, reason)

    return agent
