# Mimari Karar Kayıtları (ADR)

Bu dizin, PPSTOK çekirdek ERP ve AI/graf/Rust servislerinin tüm aktif mimari kararlarını iki net seri halinde kayıt altına alır.

## Çekirdek Alan & ERP Kararları (`0001`–`0004`)

| ADR | Başlık | Durum | İlgili Kod / Şema |
|---|---|---|---|
| [ADR-0001](./0001-data-ownership-and-outbox-bridge.md) | Veri Sahipliği, Sürümlü Outbox Zarfı ve Firestore→PostgreSQL Köprüsü | Kabul Edildi | `src/app/core/outbox/`, `database/core/002_outbox_bridge_hardening.sql`, `services/event-worker/` |
| [ADR-0002](./0002-atomic-stock-commands-and-reconciliation.md) | Atomik Stok Yaşam Döngüsü Komutları ve Salt-Okunur Mutabakat | Kabul Edildi | `src/app/core/domain/`, `src/app/core/database/stock-receipt-command.service.ts` |
| [ADR-0003](./0003-financial-finalization-and-fx-lock.md) | Tekil Finansal Hesaplama Motoru, Döviz Kuru Kilidi ve 2 Aşamalı Sayısal İçe Aktarım | Kabul Edildi | `src/app/core/domain/financial-document.utils.ts`, `currency.utils.ts` |
| [ADR-0004](./0004-rbac-environment-isolation-and-persistent-ai-gateway.md) | Ortam İzolasyonu, RBAC Matrisi, Kalıcı Action Gateway ve RAG Yetkilendirmesi | Kabul Edildi | `src/app/core/security/`, `firestore.rules`, `services/ai-service/` |

## Platform Sertleştirme & Konsolidasyon Kararları (`ADR-001`–`ADR-005`)

| ADR | Başlık | Durum | İlgili Kod / Servis |
|---|---|---|---|
| [ADR-001](./ADR-001-source-of-truth-phase-a-firestore.md) | Phase A Core Source of Truth (Cloud Firestore) & Event Relay Role | Accepted | `firestore.rules`, `services/event-worker/handlers/firestore_relay.py` |
| [ADR-002](./ADR-002-canonical-rag-store.md) | Canonical RAG Document Store & Browser Cache Boundary | Accepted | `src/app/features/ai-assistant/engines/ai-backend-client.utils.ts`, `services/ai-service/rag/` |
| [ADR-003](./ADR-003-graph-engine-mode.md) | Graph Engine Mode & Observable Fallback Policy | Accepted | `services/graph-service/engine/`, `rust/crates/graph-service/` |
| [ADR-004](./ADR-004-security-membership-rbac.md) | Verified Identity, Membership Model & Deny-by-Default RBAC/ABAC | Accepted | `src/app/core/database/auth.service.ts`, `services/ai-service/api/auth.py` |
| [ADR-005](./ADR-005-rust-backend-consolidation.md) | Rust Backend Consolidation (`graph-service`, `event-worker`, `ai-platform-api`) | Accepted | `rust/crates/{graph-service,event-worker,ai-platform-api}/` |

İlgili merkezler: [`docs/README.md`](../README.md) · [`docs/runbooks/README.md`](../runbooks/README.md) · [`docs/security/README.md`](../security/README.md)
