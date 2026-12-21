# ADR-0001: Veri Sahipliği, Sürümlü Outbox Zarfı ve Firestore→PostgreSQL Köprüsü

- **Durum:** Kabul Edildi
- **Bağlam:** PPSTOK çekirdek işletme kayıtları (31 koleksiyon) Cloud Firestore üzerinde tutulurken; isteğe bağlı yerel AI/BI (`ai-postgres`) ve bilgi grafı (`LadybugDB` / `graph-service`) ayrı konteyner ve ağlarda çalışır. Çekirdek stok/sipariş akışı AI kesintilerinden asla etkilenmemelidir.

## Karar
1. **Tek Veri Otoritesi (Core SoT):** İşletme kayıtlarının tek yazma otoritesi Firestore çekirdek veritabanıdır (bkz. [`DATA_OWNERSHIP_MATRIX.md`](../ai-bi/DATA_OWNERSHIP_MATRIX.md)). `ai-postgres` ve `LadybugDB` türetilmiş projeksiyonlardır ve çekirdek veriye yabancı anahtar (FK) veya doğrudan yazma bağımlılığı taşımaz.
2. **Sürümlü Olay Zarfı:** Her `integrationOutbox` kaydı `OUTBOX_ENVELOPE_VERSION = 1` (`eventVersion`), `eventId`, `sourceVersion`, `idempotencyKey`, `correlationId`, `actor`, `occurredAt` ve doğrulanan `payload` taşır (`src/app/core/outbox/outbox-bridge-envelope.utils.ts`, `services/event-worker/handlers/envelope.py`).
3. **İdempotent Köprü ve Monoton Projeksiyon:** `services/event-worker/handlers/firestore_bridge.py` Firestore olaylarını `ON CONFLICT (idempotency_key) DO NOTHING` ile `core-postgres.integration_outbox` tablosuna aktarır; `outbox_consumer_receipts` ve `stock_projection_state` (`last_source_version < EXCLUDED.last_source_version`) ile tekrarlı veya gecikmiş eski olayların güncel durumu ezmesini engeller.
4. **Üstel Geri Çekilme ve DLQ:** Geçici hatalar `next_attempt_at` ile üstel geri çekilme (2 sn taban, 300 sn tavan) alır; kalıcı şema hataları (`PERMANENT_VALIDATION`) veya deneme limiti dolan olaylar (`RETRY_EXHAUSTED`) geçmiş silinmeden `integration_outbox_dlq` tablosuna alınır (`database/core/002_outbox_bridge_hardening.sql`).
5. **Graf Monotonluğu ve Bütünlük Doğrulaması:** `services/graph-service/engine/ladybug_store.py` düğüm güncellemelerinde `source_version` geriye gitmesini engeller (`stale_nodes_skipped`), yeniden kurulumlarda `rebuild_and_verify` ile öksüz kenar sıfırlığını ve SHA-256 parmak izini doğrular.

## Sonuçlar
- AI, PostgreSQL veya LadybugDB servisleri tamamen kapalıyken (`AI-offline`) çekirdek ERP komutları, finansal hesaplamalar ve mutabakat kesintisiz çalışır (`ai-governance-d2.spec.ts`).
- Olay şeması v2'ye geçerken eski ve yeni zarflar `event_version` alanıyla kontrollü ayrıştırılabilir.
