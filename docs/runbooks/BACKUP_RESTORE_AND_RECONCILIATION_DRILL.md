# Runbook: Yedekleme, Geri Yükleme ve Salt-Okunur Mutabakat Tatbikatı

## 1. Yedekleme Kapsamı
| Bileşen | Otorite | Yedekleme Yöntemi |
|---|---|---|
| Cloud Firestore (31 koleksiyon) | **Birincil Core SoT** | Planlı Firestore Export (`gcloud firestore export gs://<BACKUP_BUCKET>/<DATE>`) |
| `core-postgres` (Outbox + Projeksiyon) | Türetilmiş / Köprü | `pg_dump --format=custom --no-owner` |
| `ai-postgres` (Gateway onayları + `ai_audit_logs` + RAG) | İzole AI DB | `pg_dump --format=custom --no-owner` |
| `ladybug_data` (Graf) | Yeniden kurulabilir | `business_graph.snapshot.json` veya `POST /api/graph/rebuild` |

> **Kural:** Yedek dosyaları ve tatbikat çıktıları asla Git deposuna commit edilmez ve gerçek müşteri/işletme verisi sentetik testlere taşınmaz.

## 2. Geri Yükleme Sırası
1. Çekirdek Firestore verisini hedef geri yükleme ortamına alın (`gcloud firestore import`).
2. `core-postgres` ve `ai-postgres` yedeklerini izole konteynerlere geri yükleyin (`pg_restore --clean --if-exists`).
3. Graf hizmetini geri yüklenen çekirdek olaylarla yeniden kurun ve `GET /api/graph/verify` ile `verified: true` doğrulayın.

## 3. Geri Yükleme Sonrası Zorunlu Mutabakat Kontrolü
1. Salt-okunur `buildInventoryReconciliationReport(parts, stockItems, ledgerEntries, receipts)` çalıştırın.
2. Çıktıda `isClean === true` ve 7 anomali kategorisinin tamamında `0` bulgu olduğunu teyit edin.
3. Kesinleşmiş siparişlerde `computeOrderFinancialSummary` ile `finalizedPayableAmount` / `finalizedPayableTry` değerlerinin birebir eşleştiğini doğrulayın.

## 4. Otomatik Sentetik Tatbikat Komutu
Depodaki sentetik **Yedekleme → Bozulma Simülasyonu → Geri Yükleme → Salt-Okunur Mutabakat** tatbikatını çalıştırmak için:

```bash
node --experimental-strip-types --import ./scripts/ts-resolve-hook.mjs --test \
  src/app/core/domain/tests/backup-restore-reconciliation-drill.spec.ts
```

Python köprü, kalıcı gateway ve graf yeniden kurulum testleriyle birlikte çalıştırmak için:

```bash
python3 -m unittest -v \
  services/event-worker/tests/test_outbox_bridge_and_graph.py \
  services/ai-service/tests/test_gateway_rag_d2.py
```
