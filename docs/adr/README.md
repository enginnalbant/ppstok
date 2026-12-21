# Mimari Karar Kayıtları (ADR)

Bu dizin, PPSTOK çekirdek ERP ve isteğe bağlı yerel AI/graf servislerinin temel mimari kararlarını, gerekçelerini ve geri dönüş koşullarını kaydeder.

| ADR | Başlık | Durum | İlgili Kod / Şema |
|---|---|---|---|
| [ADR-0001](./0001-data-ownership-and-outbox-bridge.md) | Veri Sahipliği, Sürümlü Outbox Zarfı ve Firestore→PostgreSQL Köprüsü | Kabul Edildi | `src/app/core/outbox/`, `database/core/002_outbox_bridge_hardening.sql`, `services/event-worker/`, `services/graph-service/` |
| [ADR-0002](./0002-atomic-stock-commands-and-reconciliation.md) | Atomik Stok Yaşam Döngüsü Komutları ve Salt-Okunur Mutabakat | Kabul Edildi | `src/app/core/domain/`, `src/app/core/database/stock-receipt-command.service.ts` |
| [ADR-0003](./0003-financial-finalization-and-fx-lock.md) | Tekil Finansal Hesaplama Motoru, Döviz Kuru Kilidi ve 2 Aşamalı Sayısal İçe Aktarım | Kabul Edildi | `src/app/core/domain/financial-document.utils.ts`, `currency.utils.ts`, `csv-import-review.utils.ts` |
| [ADR-0004](./0004-rbac-environment-isolation-and-persistent-ai-gateway.md) | Ortam İzolasyonu, RBAC Matrisi, Kalıcı Action Gateway ve RAG Yetkilendirmesi | Kabul Edildi | `src/app/core/security/`, `firestore.rules`, `services/ai-service/` |

İlgili kılavuzlar:
- Alan kuralları: [`docs/domain/STOCK_LIFECYCLE_AND_RECONCILIATION.md`](../domain/STOCK_LIFECYCLE_AND_RECONCILIATION.md), [`docs/domain/FINANCIAL_DOCUMENTS_AND_CURRENCY.md`](../domain/FINANCIAL_DOCUMENTS_AND_CURRENCY.md)
- İşletim runbook seti: [`docs/runbooks/README.md`](../runbooks/README.md)
- Veri sahipliği matrisi: [`docs/ai-bi/DATA_OWNERSHIP_MATRIX.md`](../ai-bi/DATA_OWNERSHIP_MATRIX.md)
