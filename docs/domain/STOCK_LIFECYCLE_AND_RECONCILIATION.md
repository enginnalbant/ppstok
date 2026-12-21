# Alan Kılavuzu: Stok Yaşam Döngüsü, Defter ve Mutabakat

Bu belge PPSTOK envanter çekirdeğinin değişmez alan kurallarını (invariants) tanımlar.

## 1. Desteklenen Atomik Komutlar
Tüm stok hareketleri `StockReceiptCommandService` üzerinden tek atomik işlemde `stockReceipts`, `stoklar`, `stockItems`, `inventoryLedger` ve `integrationOutbox` koleksiyonlarını birlikte günceller:

| Komut | Fiş Hareket Türü (`firestore.rules`) | Defter İşlemi | Toplam Stok Etkisi | Rezervasyon Etkisi | Outbox Olayı |
|---|---|---|---|---|---|
| `ReceiveStock` | `Giriş` | `RECEIVE` | `+qty` | `0` | `StockReceived` |
| `ReverseStockReceipt` | `Ters Fiş` | `ISSUE` | `-qty` | `0` | `StockIssued` |
| `ISSUE` | `Çıkış` | `ISSUE` | `-qty` | `0` | `StockIssued` |
| `TRANSFER` | `Transfer` | `TRANSFER` | `0` (lokasyonlar arası) | `0` | `StockTransferred` |
| `RESERVE` | `Düzeltme` | `RESERVE` | `0` | `+qty` | `StockReserved` |
| `RELEASE_RESERVE` | `Düzeltme` | `RELEASE_RESERVE` | `0` | `-qty` | `StockReleased` |
| `ADJUST` | `Düzeltme` | `ADJUST` | `counted - current` | `0` | `StockAdjusted` |
| `RETURN` (`CUSTOMER_IN` / `SUPPLIER_OUT`) | `İade` | `RECEIVE` / `ISSUE` | `+qty` / `-qty` | `0` | `StockReceived` / `StockIssued` |

## 2. Değişmez Kurallar (Invariants)
- **Serbest Stok Kuralı:** Her lokasyonda `serbest = quantity - reservedQty >= 0` korunur (`allowNegativeStock = false` varsayılanında).
- **Kapsam Sınırı:** Ürün kartı, lokasyon stok kalemi ve fiş aynı `inventoryScopeId` içinde olmalıdır; aksi durumda `SCOPE_VIOLATION` döner.
- **Eşzamanlılık:** `expectedPartVersions` eşleşmezse işlem reddedilir (`VERSION_CONFLICT`).
- **İdempotency:** Aynı `idempotencyKey` + aynı `payloadFingerprint` tekrar çağrısında yeni yazma yapmaz (`IDEMPOTENT_REPLAY`); farklı yük `IDEMPOTENCY_CONFLICT` fırlatır.
- **Ters Fiş Kuralı:** Bir fiş en fazla bir kez terslenebilir (`ALREADY_REVERSED`); ters fişin kendisi tekrar terslenemez.

## 3. Salt-Okunur Çapraz Mutabakat (`buildInventoryReconciliationReport`)
`src/app/core/domain/inventory-reconciliation.utils.ts` veriyi değiştirmeden şu 7 kök nedeni denetler:
1. `negative_stock` — Lokasyonda negatif fiziksel bakiye.
2. `negative_reservation` — Negatif rezervasyon miktarı.
3. `reserved_exceeds_quantity` — Rezerve miktarın fiziksel bakiyeyi aşması.
4. `orphan_stock_item` — Ürün kartı olmayan sahipsiz lokasyon kaydı.
5. `part_vs_location_balance_mismatch` — Ürün kartı `initialQty` ile lokasyon toplamlarının uyuşmaması.
6. `ledger_vs_part_balance_mismatch` — `inventoryLedger` net delta toplamının ürün bakiyesiyle uyuşmaması.
7. `receipt_ledger_mismatch` — Fiş satırının referans verdiği `ledgerEntryId` kaydının eksik veya delta tutarsız olması.

Rapor yalnızca 0 bulgu olduğunda `isClean: true` döner.
