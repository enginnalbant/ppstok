# Runbook: Staging Duman Testi (Smoke) ve Geri Alma (Rollback)

## 1. Sürüm Öncesi Zorunlu Kalite Kapıları
Her sürüm adayında aşağıdaki kontrollerin tamamı çalıştırılır ve çıktı kanıtı kaydedilir:

```bash
# 1. Tip ve mimari sınır/boyut/doğrudan-yazma denetimi
bun run typecheck
bun run check:arch
bun run index:check

# 2. Çekirdek TS birim ve sözleşme testleri + yedekleme/mutabakat tatbikatı
bun run test:ci

# 3. Python olay köprüsü, kalıcı Action Gateway, RAG ve graf testleri
python3 -m unittest -v \
  services/event-worker/tests/test_outbox_bridge_and_graph.py \
  services/ai-service/tests/test_gateway_rag_d2.py

# 4. Rust / WASM kurulu ortamlarda
bun run check:rust && bun run build:wasm && bun run verify:wasm

# 5. Üretim derlemesi
bun run build
```

## 2. Staging Duman Testi (Smoke) Kontrol Listesi
1. **Uygulama Erişimi:** Ana sayfa `HTTP 200 OK` döner; konsolda engelleyici çalışma zamanı hatası yoktur.
2. **Sentetik Stok Akışı:** Sentetik ürünle Mal Kabul (`Giriş`) → Transfer/Çıkış → Ters Fiş çalıştırılır; salt-okunur mutabakat `isClean: true` döner.
3. **Finansal Tutarlılık:** Sentetik dövizli siparişte ekran özeti, detay PDF, bekleyen PDF ve cari satırının aynı kuruş tutarını ürettiği teyit edilir.
4. **AI-Offline Dayanıklılığı:** AI servisleri kapalıyken yukarıdaki çekirdek işlemlerin hatasız tamamlandığı doğrulanır.
5. **Opsiyonel AI Profili (aktifse):**
   - `GET http://127.0.0.1:8010/api/health/ai` → `gatewayPersistence` aktif (`postgres-durable` veya `sqlite-durable`).
   - `GET http://127.0.0.1:8020/api/graph/verify` → `"verified": true`.
6. **Güvenlik Kuralları ve Migrasyon Onay Kapısı:** `firestore.rules` ve SQL migrasyonları (`002_outbox_bridge_hardening.sql`, `003_gateway_rag_persistence.sql`) canlıya yalnızca staging doğrulaması + açık onay sonrası uygulanır.

## 3. Geri Alma (Rollback) Prosedürü
1. **Frontend / Vercel:** Önceki sağlıklı üretim dağıtımına anında geri dönün (statik `dist/` paketi durumsuzdur).
2. **Firestore Kuralları:** Önceki doğrulanmış `firestore.rules` sürümünü geri yükleyin; `inventoryLedger`, `integrationOutbox` ve `ai_audit_logs` silme yasağını asla gevşetmeyin.
3. **Eklemeli SQL Migrasyonları:** `002_*` ve `003_*` migrasyonları yalnızca yeni sütun/tablo ekler (mevcut sütunları silmez); uygulama eski sürüme döndüğünde şema geriye uyumludur.
4. **Graf / AI Kurtarma:** Geri alma sonrası [`OUTBOX_DLQ_AND_GRAPH_RECOVERY.md`](./OUTBOX_DLQ_AND_GRAPH_RECOVERY.md) ve [`BACKUP_RESTORE_AND_RECONCILIATION_DRILL.md`](./BACKUP_RESTORE_AND_RECONCILIATION_DRILL.md) adımlarıyla doğrulama yapın.
