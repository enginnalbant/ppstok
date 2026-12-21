# ADR-0002: Atomik Stok Yaşam Döngüsü Komutları ve Salt-Okunur Mutabakat

- **Durum:** Kabul Edildi
- **Bağlam:** Eski UI servislerinin doğrudan `stoklar`, `stockItems` veya `stokHareketleri` koleksiyonlarına kısmi yazma yapması bakiye sapmasına, rezervasyon ihlallerine ve eşzamanlı yarış koşullarına (lost update) yol açıyordu.

## Karar
1. **Tek Atomik Komut Katmanı:** Tüm stok mutasyonları saf alan planlayıcılarından (`planReceiveStockCommand`, `planReverseStockReceiptCommand`, `planStockLifecycleCommand`) geçer ve `StockReceiptCommandService` üzerinden tek Firestore işlemi içinde commit edilir.
2. **Kapsanan 8 İşlem:** Mal Kabul (`RECEIVE`), Ters Fiş (`REVERSE`), Çıkış (`ISSUE`), Depo/Lokasyon Transferi (`TRANSFER`), Rezervasyon (`RESERVE`), Rezervasyon Çözme (`RELEASE_RESERVE`), Sayım Düzeltme (`ADJUST`) ve İade (`RETURN`).
3. **Eşzamanlılık, İdempotency ve Yazma Bütçesi:**
   - İyimser kilit (`expectedPartVersions`) çakışmasında `VERSION_CONFLICT` üretilir.
   - Aynı `idempotencyKey` + aynı `payloadFingerprint` `IDEMPOTENT_REPLAY` döner; farklı yük `IDEMPOTENCY_CONFLICT` ile reddedilir.
   - Firestore 500 yazma sınırına karşı güvenli bütçe (`SAFE_TX_WRITE_BUDGET = 400`) aşılırsa `TRANSACTION_LIMIT_EXCEEDED` üretilir.
4. **Mimari Doğrudan Yazma Kapısı:** `scripts/check-architecture.mjs` (`bun run check:arch`) UI/feature katmanından doğrudan stok koleksiyonlarına yetkisiz yazma yapılmasını CI kapısı olarak engeller.
5. **Salt-Okunur Çapraz Mutabakat:** `buildInventoryReconciliationReport` (`src/app/core/domain/inventory-reconciliation.utils.ts`) giriş koleksiyonlarını asla değiştirmeden ürün↔lokasyon, defter↔ürün, fiş↔defter, negatif bakiye ve rezervasyon taşması dahil 7 kök nedeni raporlar.

## Sonuçlar
- Kısmi yazma veya ağ hatasında stok kartı, lokasyon, defter (`inventoryLedger`), fiş (`stockReceipts`) ve outbox (`integrationOutbox`) arasında sapma oluşmaz.
- Mutabakat motoru denetim ve kurtarma tatbikatlarında yan etkisiz (read-only) olarak güvenle çalıştırılabilir.
