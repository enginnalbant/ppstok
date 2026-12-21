# Runbook: Outbox / DLQ Kurtarma ve Graf Yeniden Kurulum Doğrulaması

## 1. Kapsam ve Tetikleyiciler
- `integration_outbox` içinde `FAILED` veya `DEAD_LETTER` kayıtlarının artması.
- `GET http://127.0.0.1:8020/api/graph/verify` sonucunda `verified: false` veya öksüz kenar (`orphan_edges`) bildirilmesi.

## 2. Teşhis Adımları (Salt-Okunur)
1. Kuyruk ve DLQ dağılımını kontrol edin (`core-postgres`):
   ```sql
   SELECT processing_status, COUNT(*)
   FROM integration_outbox
   GROUP BY processing_status;

   SELECT event_id, event_type, failure_category, attempt_count, last_error, failed_at
   FROM integration_outbox_dlq
   ORDER BY failed_at DESC
   LIMIT 25;
   ```
2. Graf bütünlüğünü doğrulayın:
   ```bash
   curl -sSf http://127.0.0.1:8020/api/graph/verify
   ```
   Beklenen çıktı: `"verified": true`, `"orphan_edges": []`, `"invalid_nodes": []`.

## 3. DLQ Müdahalesi (Geçmiş Silinmeden)
- **`PERMANENT_VALIDATION`:** Olay zarfı (`event_version`, `source_version`, `event_type` veya `payload`) şema ihlali içerir. Kodu veya üretici hatasını düzeltmeden yeniden kuyruğa almayın.
- **`RETRY_EXHAUSTED`:** Geçici servis kesintisi (ör. `graph-service` yeniden başlatması) giderildikten sonra olay geçmişini silmeden yeniden planlayın:
  ```sql
  UPDATE integration_outbox
  SET processing_status = 'PENDING',
      attempt_count = 0,
      next_attempt_at = NOW(),
      last_error = NULL
  WHERE event_id = '<EVENT_ID>'
    AND processing_status = 'DEAD_LETTER';

  UPDATE integration_outbox_dlq
  SET replayed_at = NOW()
  WHERE event_id = '<EVENT_ID>';
  ```
- Tek bir partiyi doğrulamak için worker'ı bir kez çalıştırın:
  ```bash
  docker compose --profile ai exec event-worker python worker.py --once
  ```

## 4. Graf Yeniden Kurulum ve Parmak İzi Doğrulaması
1. Çekirdek olaylardan üretilen kanonik düğüm ve kenarları `POST /api/graph/rebuild` uç noktasına gönderin.
2. Yanıtta `"status": "rebuilt"`, `"verified": true`, `"orphan_edges": []` ve deterministik SHA-256 `"fingerprint"` alanının oluştuğunu doğrulayın.
3. Yeniden kurulum sonrası `GET /api/graph/verify` çağrısı aynı `fingerprint` değerini döndürmelidir.

## 5. Çekirdek ERP Etkisi
Bu runbook boyunca çekirdek Firestore ERP işlemleri (`ReceiveStock`, stok yaşam döngüsü, sipariş ve cari) kesintisiz çalışmaya devam eder; AI/graf kesintisi çekirdek yazma yolunu bloklamaz.

## 6. Teslimat Sahipliği (ADR-001) & Yedek/RPO/RTO Hedefleri
- **Core SoT:** Cloud Firestore (`integrationOutbox`).
- **Relay:** `services/event-worker/handlers/firestore_relay.py` (`--relay-firestore` veya `FIRESTORE_RELAY_ENABLED=true`).
- **Delivery Worker:** `services/event-worker/worker.py` (`FOR UPDATE SKIP LOCKED`, `consumer_deliveries`, monotonik stok projeksiyonu, `ai_audit_logs`).
- **Tarayıcı UI (`AiGraphOutboxService`):** Varsayılan salt-okunur (`browserDeliveryEnabled = false`); uzak API hatalarında asla `PUBLISHED` yazmaz.
- **Yedekleme Hedefleri:** Firestore otomatik GCS dışa aktarım (**RPO ≤ 15 dk, RTO ≤ 60 dk**); PostgreSQL (`siparis_core`, `siparis_ai`) için izole `pg_dump --format=custom` + geri yükleme tatbikatı; graf projeksiyonu `POST /api/graph/rebuild` ile her an çekirdek olaylardan yeniden üretilebilir.
