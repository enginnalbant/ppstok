# DATA OWNERSHIP MATRIX — VERİ SAHİPLİĞİ VE YAZMA OTORİTESİ (MİM-01)

> **Durum:** Güncellendi (Dalga A / Paket A4 — 19 Ana + 11 Envanter + 1 Outbox = **31 Koleksiyon**)
> **En Kritik Mimari Kural:** AI, işletmenin gerçek kayıtlarının sahibi değildir. Gerçek verinin tek otoritesi (**Source of Truth**) ana uygulamadır (Faz A: Cloud Firestore; Faz B ayrı ADR/onay ile açılırsa `core-postgres`). AI veritabanı (`ai-postgres`) ve Graph (`LadybugDB`) yeniden oluşturulabilir yardımcı projeksiyon katmanlarıdır.

---

## 1. Veri Alanları, İzolasyon ve Yedekleme Sınırları

| Veri Alanı | Teknoloji | Yetki & Sorumluluk | Yeniden Oluşturulabilir mi? | Yedek / Geri Yükleme Sorumlusu |
|---|---|---|---|---|
| **Core Database (SoT)** | Cloud Firestore (Faz A) / `core-postgres` (Faz B — planlanan) | Stok, Fiş, Hareket Defteri, Cari, Satınalma, Fason, Sipariş ve Outbox kayıtlarının tek gerçek kaynağı | Hayır — birincil işletme kaydı | Çekirdek Veri / Operasyon Sorumlusu (ayrı yedek + mutabakat) |
| **AI Database** | İzole `ai-postgres` (PostgreSQL 16 + `pgvector`) | Sohbetler, hafıza, vektör embedding'ler, belge parçaları, geri bildirimler, öğrenilmiş kurallar, eval ve audit log | Kısmen: aktivite/belge projeksiyonları yeniden üretilir; sohbet, geri bildirim ve onaylı kurallar bağımsız yedeklenir | AI / Veri Platformu Sorumlusu |
| **Graph Database** | `LadybugDB` (Tek yazma sahibi: `graph-service`) | Ürün–Tedarikçi–Sipariş–Stok–Fason–Cari–Belge ilişkisel graf katmanı | Evet — tamamen Core verisinden `rebuild` edilebilir | AI / Graph Sorumlusu (Core’dan yeniden inşa) |

---

## 2. Kritik Stok Koleksiyonları Arasındaki Fark (Tek Bakış)

| Koleksiyon | Rolü ve Kapsamı | Değişmezlik | Mevcut Yazıcılar | Hedef Yetkili Yazıcı (Dalga B/C) |
|---|---|---|---|---|
| `stoklar` | Ürün ana kartı (SKU, ad, birim, kategori, emniyet stoğu; legacy `initialQty`) | Güncellenebilir (kart metaverisi) | `inventory.service`, `inventory-catalog.service`, `mal-kabul.service`, `stock-movement-wizard.service`, `inv-barcode-panel.component` *(legacy UI yazıcısı)*, `local-db/*` | Katalog komutları (metaveri) + atomik fiş komutu (türetilmiş bakiye senkronu) |
| `stockItems` | Depo/lokasyon bazlı fiziksel ve rezerve stok bakiyesi | Yalnızca hareketle değişmeli | `stock-movement-wizard.service` (atomik tx), `inventory-engine.service` | Yalnızca güvenilen stok hareket/fiş komut katmanı |
| `inventoryLedger` | Değiştirilemez (append-only) envanter hareket defteri | **Değiştirilemez & Silinemez** (`firestore.rules:654`) | `stock-movement-wizard.service` (atomik tx), `inventory-engine.service` | Yalnızca güvenilen stok hareket/fiş komut katmanı (ters kayıt = karşı hareket) |
| `stockReceipts` | Stok fişi başlığı, sıralı fiş numarası ve `idempotencyKey` kilidi | Yalnızca `COMPLETED → REVERSED`, **Silinemez** (`firestore.rules:672-689`) | `stock-movement-wizard.service` (`runAtomicReceiptTransaction`) | Yalnızca güvenilen mal kabul / stok fişi komut katmanı |
| `inventoryCounters` | Yıllık artan fiş numarası sayacı | Yalnızca monotonic artış (`lastSeq > existing.lastSeq`), **Silinemez** | `runAtomicReceiptTransaction` | Yalnızca güvenilen fiş transaction katmanı |
| `stokHareketleri` | Legacy (eski) stok hareket kaydı | Legacy (güncellenebilir) | `mal-kabul.service.ts`, `stock-movements.service.ts`, `bulk-count.service.ts`, `stock-wizard.service.ts` | **Dalga B/C sonunda yeni yazıma kapatılacak** (tek defter: `inventoryLedger`) |

---

## 3. Tam Koleksiyon Sahiplik ve Operasyon Tablosu (31 Koleksiyon)

### 3.1 Ana İşletme Koleksiyonları (`ALL_COLLECTIONS` — 19 Koleksiyon)

| Firestore Koleksiyonu | Modül Sahibi | Okuma Kapsamı (Faz A) | Yetkili Yazıcı (Mevcut → Hedef) | Türetilen Kayıt / Projeksiyon | Saklama & Geri Yükleme Sorumlusu |
|---|---|---|---|---|---|
| `cariler` | `features/cari` | `ownerId == uid` | `cari.service` → Cari komutu | `ai_activity_events`, Graph `Supplier`/`Customer` | Sürekli; Core yedek |
| `cariHareketleri` | `features/cari` | `ownerId == uid` | `cari.service`, `mal-kabul.service` → Cari finans komutu | `ai_activity_events`, Graph `Invoice`/`Payment` | Sürekli (ters kayıtla düzeltilir); Core yedek |
| `mutabakatlar` | `features/cari` | `ownerId == uid` | `cari` mutabakat servisi → Cari komutu | `ai_activity_events`, Graph `BELONGS_TO` | Dönemsel arşiv; Core yedek |
| `cariFasonFiyatlar` | `features/fason` | `ownerId == uid` | `fason.service` → Fason komutu | `ai_activity_events`, Graph `QUOTED_FOR` | Sürekli; Core yedek |
| `stoklar` | `features/inventory` | `ownerId == uid` + aktif kapsam | Parçalı (Bkz. §2) → Katalog + Fiş komutu | `ai_activity_events`, `ai_embeddings`, Graph `Product` | Sürekli; Core yedek + mutabakat |
| `stokHareketleri` | `features/inventory` | `ownerId == uid` + aktif kapsam | Legacy servisler → **Kapatılacak (Dalga B/C)** | `ai_activity_events`, Graph `StockMovement` | Arşiv (salt okunur miras); Core yedek |
| `stokSayimRaporlar` | `features/inventory` | `ownerId == uid` | `bulk-count.service` → Sayım farkı komutu | `ai_activity_events`, Graph `StockMovement` | Denetim arşivi; Core yedek |
| `siparisler` | `features/orders` | `ownerId == uid` | `orders`, `mal-kabul`, `purchasing` → Sipariş + Teslim komutu | `ai_activity_events`, Graph `PurchaseOrder` | Sürekli (kapanmış tutar kilitli); Core yedek |
| `plannedOrders` | `features/purchasing` | `ownerId == uid` | `planned-orders.service`, `approval-wizard.service` → Satın alma komutu | `ai_activity_events`, Graph `PurchaseRequest` | Sürekli; Core yedek |
| `talepler` | `features/purchasing` | `ownerId == uid` | `purchasing` servisleri → Talep komutu | `ai_activity_events`, Graph `PurchaseRequest` | Sürekli; Core yedek |
| `fasonIsler` | `features/fason` | `ownerId == uid` | `fason.service`, `mal-kabul.service` → Fason + Mal kabul komutu | `ai_activity_events`, Graph `SubcontractOrder` | Sürekli; Core yedek |
| `jobShipments` | `features/fason` | `ownerId == uid` | `fason.service` → Fason sevkiyat komutu | `ai_activity_events`, Graph `MOVED_TO`/`RETURNED_FROM` | Sürekli; Core yedek |
| `sablonlar` | `features/orders` | `ownerId == uid` | `orders` servisi | Yok | Uygulama ayarı; Core yedek |
| `notebooks` | `features/islerim` | `ownerId == uid` | `planning-workspace.service` | Opsiyonel RAG | Kullanıcı çalışma alanı; bağımsız saklama |
| `notes` | `features/islerim` | `ownerId == uid` | `planning-workspace.service` | Opsiyonel RAG | Kullanıcı çalışma alanı; bağımsız saklama |
| `todos` | `features/islerim` | `ownerId == uid` | `planning-workspace.service` | Yok | Kullanıcı çalışma alanı |
| `events` | `features/islerim` | `ownerId == uid` | `planning-workspace.service` | Yok | Kullanıcı çalışma alanı |
| `reminders` | `features/islerim` | `ownerId == uid` | `planning-workspace.service` | Yok | Kullanıcı çalışma alanı |
| `bookmarks` | `features/tools` | `ownerId == uid` | `tools.service` | Yok | Kullanıcı çalışma alanı |

### 3.2 Envanter Motoru Koleksiyonları (`INVENTORY_ENGINE_COLLECTIONS` — 11 Koleksiyon)

> **Tek Stok Motoru Kararı:** `features/inventory/` motoru stok alanının tek sahibidir. İkinci bir InvenTree sunucusu veya paralel stok motoru **kurulmayacaktır**.

| Firestore Koleksiyonu | Modül Sahibi | Okuma Kapsamı (Faz A) | Yetkili Yazıcı (Mevcut → Hedef) | Core PostgreSQL Hedefi (Faz B) | Saklama & Yedek Sorumlusu |
|---|---|---|---|---|---|
| `partCategories` | `features/inventory` | `ownerId == uid` | `inventory-engine.service` → Katalog komutu | `product_categories` | Sürekli; Core yedek |
| `warehouses` | `features/inventory` | `ownerId == uid` | `inventory-engine.service` → Depo komutu | `warehouses` | Sürekli; Core yedek |
| `stockLocations` | `features/inventory` | `ownerId == uid` | `inventory-engine.service` → Depo komutu | `warehouse_locations` | Sürekli; Core yedek |
| `stockItems` | `features/inventory` | `ownerId == uid` + aktif kapsam | `stock-movement-wizard`, `inventory-engine` → Yalnızca fiş/hareket komutu | `stock_items`, `stock_reservations` | Sürekli (defterden mutabık); Core yedek |
| `supplierParts` | `features/inventory` | `ownerId == uid` | `inventory-db.service` → Tedarik kataloğu komutu | `supplier_quotes` | Sürekli; Core yedek |
| `purchaseQuotations` | `features/inventory` | `ownerId == uid` | `inventory-db.service` → Teklif komutu | `supplier_quotes`, `supplier_quote_lines` | Denetim arşivi; Core yedek |
| `inventoryLedger` | `features/inventory` | `ownerId == uid` + aktif kapsam | `stock-movement-wizard`, `inventory-engine` → Yalnızca fiş/hareket komutu | `stock_movements` (immutable) | **Silinemez**, süresiz denetim izi; Core yedek |
| `inventoryEvents` | `features/inventory` | `ownerId == uid` + aktif kapsam | `inventory-engine.service` | Dahili domain log | **Silinemez**; Core yedek |
| `inventorySettings` | `features/inventory` | `ownerId == uid` | `inventory-engine.service` | Uygulama yapılandırması | Uygulama ayarı; Core yedek |
| `stockReceipts` | `features/inventory` | `ownerId == uid` + aktif kapsam | `runAtomicReceiptTransaction` → Güvenilen mal kabul/fiş komutu | `goods_receipts` / `stock_receipts` | **Silinemez** (`COMPLETED → REVERSED`); Core yedek |
| `inventoryCounters` | `features/inventory` | `ownerId == uid` | `runAtomicReceiptTransaction` → Güvenilen fiş sayaç katmanı | Yıllık sayaç tablosu | **Silinemez** (monotonic); Core yedek |

### 3.3 Transactional Outbox Köprüsü (1 Koleksiyon)

| Firestore Koleksiyonu | Modül Sahibi | Okuma Kapsamı | Yetkili Yazıcı | Güncel Durum & Planlanan Köprü | Saklama & Yedek |
|---|---|---|---|---|---|
| `integrationOutbox` | `core/outbox` | `ownerId == uid` | Atomik fiş / domain komutları (`outbox-db.service`) | **Faz A (Mevcut):** İstemci Firestore `integrationOutbox`’a yazar; `services/event-worker/worker.py` ise yalnız `core-postgres` tablosunu okur. **Dalga D:** `StockReceived` için doğrulanmış Firestore → tüketici/köprü kurulacak. | **Silinemez** (`firestore.rules:721`); audit izi korunur |

---

## 4. Kesin Yasaklar (Governance Invariants)

1. **AI doğrudan Core DB’ye yazamaz veya SQL çalıştıramaz** — tüm okuma/taslak/onay akışları yalnızca `AI Action Gateway` ve yetkili çekirdek iş komutundan geçer.
2. **Geçmiş stok ve finans kayıtları silinerek düzeltilmez** — `inventoryLedger`, `stockReceipts`, `inventoryCounters` ve `integrationOutbox` silmeye kapalıdır; düzeltmeler karşı hareket / ters fiş ile yapılır.
3. **AI veya grafik servisi kapalıyken** tüm Stok, Mal Kabul, Sipariş, Cari ve Fason iş akışları kesintisiz çalışmaya devam eder.
