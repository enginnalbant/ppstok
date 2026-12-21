# PPSTOK İşletim Runbook Merkezi

Bu dizin, üretim ve hazırlık (staging) ortamlarında olay müdahalesi, yedekleme/geri yükleme, gizli anahtar yönetimi, mutabakat ve güvenli sürüm geçişi prosedürlerini içerir.

| Runbook | Amaç | Hedef RTO | Hedef RPO |
|---|---|---|---|
| [OUTBOX_DLQ_AND_GRAPH_RECOVERY.md](./OUTBOX_DLQ_AND_GRAPH_RECOVERY.md) | `integration_outbox` / DLQ kurtarma, teslimat sahipliği (ADR-001) ve graf yeniden kurulum doğrulaması | 15 dk | 0 olay kaybı (geçmiş silinmez) |
| [BACKUP_RESTORE_AND_RECONCILIATION_DRILL.md](./BACKUP_RESTORE_AND_RECONCILIATION_DRILL.md) | Yedek alma, geri yükleme ve salt-okunur çapraz mutabakat tatbikatı | 30 dk | Son yedek anı |
| [SECRETS_AND_DEPLOYMENT.md](./SECRETS_AND_DEPLOYMENT.md) | Gizli anahtar yönetimi, ortam değişkenleri ve güvenli dağıtım kontrol listesi | — | — |
| [STAGING_SMOKE_AND_ROLLBACK.md](./STAGING_SMOKE_AND_ROLLBACK.md) | Sürüm öncesi kalite kapıları, staging duman testi ve geri alma (rollback) | 10 dk | 0 veri bozulması |

> **Operasyonel Güvenlik Kuralı:** Canlı `firestore.rules` dağıtımı ve canlı veritabanı migrasyonu, bu runbook'lardaki staging doğrulaması tamamlanıp açık kullanıcı onayı alınmadan uygulanmaz.
