# DATA OWNERSHIP MATRIX — LOCAL AI BUSINESS INTELLIGENCE (AŞAMA 1)

> **Durum:** Tamamlandı (Faz 1 — Veri Sahipliği & Sınır Sözleşmesi)
> **En Kritik Mimari Kural:** AI, işletmenin gerçek kayıtlarının sahibi değildir. Gerçek verinin tek otoritesi (**Source of Truth**) ana uygulamadır (Faz A: Cloud Firestore; Faz B: Local `core-postgres`). AI veritabanı (`ai-postgres`) ve Graph (`LadybugDB`) yeniden oluşturulabilir yardımcı projeksiyon katmanlarıdır.

---

## 1. Veri Alanları ve İzolasyon Sınırları

| Veri Alanı | Teknoloji | Yetki & Sorumluluk | Yeniden Oluşturulabilir mi? |
|---|---|---|---|
| **Core Database (SoT)** | Cloud Firestore (Faz A) / `core-postgres` (Faz B) | Stok, Cari, Satınalma, Fason, Sipariş, Onay ve Outbox kayıtlarının tek gerçek kaynağı | Hayır — birincil işletme kaydı |
| **AI Database** | İzole `ai-postgres` (PostgreSQL 16 + `pgvector`) | Sohbetler, hafıza, vektör embedding'ler, belge parçaları, geri bildirimler, öğrenilmiş kurallar, model/prompt sürümleri, eval ve audit log | Kısmen: aktivite/belge projeksiyonları yeniden üretilir; sohbet, geri bildirim ve onaylı kurallar bağımsız yedeklenir |
| **Graph Database** | `LadybugDB` (Tek yazma sahibi: `graph-service`) | Ürün–Tedarikçi–Sipariş–Stok–Fason–Cari–Belge ilişkisel graf katmanı | Evet — tamamen Core verisinden `rebuild` edilebilir |

---

## 2. Mevcut Koleksiyon Sahiplik Tablosu (28 Koleksiyon + Outbox)

### 2.1 Ana İşletme Koleksiyonları (`ALL_COLLECTIONS` — 19 Koleksiyon)

| Firestore Koleksiyonu | Modül Sahibi | Core PostgreSQL Hedefi (Faz B) | AI DB Projeksiyonu | Graph Node / Edge |
|---|---|---|---|---|
| `cariler` | `features/cari` | `business_partners`, `suppliers`, `customers`, `current_accounts` | `ai_activity_events` | `Supplier`, `Customer`, `CurrentAccount` |
| `cariHareketleri` | `features/cari` | `account_transactions`, `invoices`, `payments` | `ai_activity_events` | `Invoice`, `Payment`, `INVOICED_BY`, `PAID_BY` |
| `mutabakatlar` | `features/cari` | `account_periods` | `ai_activity_events` | `BELONGS_TO` |
| `cariFasonFiyatlar` | `features/fason` | `subcontract_costs` | `ai_activity_events` | `QUOTED_FOR` |
| `stoklar` | `features/inventory` | `products` | `ai_activity_events`, `ai_embeddings` | `Product` |
| `stokHareketleri` | `features/inventory` | `stock_movements` | `ai_activity_events` | `StockMovement`, `MOVED_FROM`, `MOVED_TO` |
| `stokSayimRaporlar` | `features/inventory` | `stock_movements` (reconciliation) | `ai_activity_events` | `StockMovement` |
| `siparisler` | `features/orders` | `purchase_orders`, `purchase_order_lines`, `goods_receipts` | `ai_activity_events` | `PurchaseOrder`, `ORDERED_AS`, `DELIVERED_AS` |
| `plannedOrders` | `features/purchasing` | `purchase_requests`, `purchase_request_lines` | `ai_activity_events` | `PurchaseRequest`, `REQUESTED_AS` |
| `talepler` | `features/purchasing` | `purchase_requests` | `ai_activity_events` | `PurchaseRequest` |
| `fasonIsler` | `features/fason` | `subcontractors`, `subcontract_orders`, `subcontract_materials` | `ai_activity_events` | `Subcontractor`, `SubcontractOrder`, `OUTSOURCED_TO`, `PROCESSED_BY`, `RETURNED_FROM` |
| `jobShipments` | `features/fason` | `subcontract_shipments`, `subcontract_receipts` | `ai_activity_events` | `MOVED_TO`, `RETURNED_FROM` |
| `sablonlar` | `features/orders` | `notifications` / templates | Yok | Yok |
| `notebooks` | `features/islerim` | Workspace (local/Firestore) | Opsiyonel RAG | `Document` (opsiyonel) |
| `notes` | `features/islerim` | Workspace (local/Firestore) | Opsiyonel RAG | `Document` (opsiyonel) |
| `todos` | `features/islerim` | `reminders` | Yok | Yok |
| `events` | `features/islerim` | `reminders` | Yok | Yok |
| `reminders` | `features/islerim` | `reminders` | Yok | Yok |
| `bookmarks` | `features/islerim` | Workspace (local/Firestore) | Yok | Yok |

### 2.2 InvenTree-Powered Envanter Motoru Koleksiyonları (`INVENTORY_ENGINE_COLLECTIONS` — 9 Koleksiyon)

> **StockYard / InvenTree Koruma Kararı:** Mevcut `features/inventory/` motoru (12 saf motor + 10 canlı pano görünümü + atomik Firestore defteri) stok alanının tek sahibidir. İkinci bir InvenTree sunucusu veya paralel stok motoru **kurulmayacaktır**.

| Firestore Koleksiyonu | Modül Sahibi | Core PostgreSQL Hedefi (Faz B) | AI DB Projeksiyonu | Graph Node / Edge |
|---|---|---|---|---|
| `partCategories` | `features/inventory` | `product_categories` | `ai_activity_events` | `BELONGS_TO` |
| `warehouses` | `features/inventory` | `warehouses` | `ai_activity_events` | `Warehouse` |
| `stockLocations` | `features/inventory` | `warehouse_locations` | `ai_activity_events` | `Warehouse`, `STORED_AT` |
| `stockItems` | `features/inventory` | `stock_items`, `stock_reservations` | `ai_activity_events` | `Product`, `STORED_AT` |
| `supplierParts` | `features/inventory` | `supplier_quotes` (catalog pricing) | `ai_activity_events` | `SUPPLIES`, `QUOTED_FOR` |
| `purchaseQuotations` | `features/inventory` | `supplier_quotes`, `supplier_quote_lines` | `ai_activity_events` | `SupplierQuote`, `QUOTED_FOR` |
| `inventoryLedger` | `features/inventory` | `stock_movements` (immutable ledger) | `ai_activity_events` | `StockMovement` |
| `inventoryEvents` | `features/inventory` | Internal domain log | `ai_activity_events` | Yok (Outbox üzerinden) |
| `inventorySettings` | `features/inventory` | Application config | Yok | Yok |

### 2.3 Transactional Outbox Köprüsü (Yeni — Faz 2)

| Firestore Koleksiyonu | Modül Sahibi | Core PostgreSQL Hedefi (Faz B) | Görevi |
|---|---|---|---|
| `integrationOutbox` | `core/outbox` | `integration_outbox` | Ana işlemle aynı atomik `writeBatch` / SQL transaction içinde yazılan kalıcı olay kuyruğu. `event-worker` tarafından idempotent işlenerek AI DB ve Graph'a aktarılır. Silinemez (audit geçmişi korunur). |

---

## 3. Kesin Yasaklar (Governance Invariants)

1. **AI doğrudan Core DB'ye yazamaz veya SQL çalıştıramaz** — tüm okuma/taslak/onay işlemleri yalnızca `AI Action Gateway` (Faz 8) üzerinden RBAC ve sunucu tarafı `workflow_approvals` kontrolüyle yapılır.
2. **Stok miktarı ve cari bakiye doğrudan üzerine yazılarak değiştirilmez** — hareket defterinden (`inventoryLedger` / `stock_movements` ve `account_transactions`) deterministik olarak hesaplanır; hatalı cari kayıtlar silinmez, ters kayıt (`PaymentReversed` / adjustment) ile düzeltilir.
3. **AI veritabanı kapalı veya arızalı olsa bile** ana uygulamanın tüm Stok, Cari, Satınalma ve Fason işlemleri kesintisiz çalışmaya devam eder.
