# PPSTOK — Stok, Satın Alma, Sipariş, Cari ve Fason Yönetim Sistemi

PPSTOK; stok, mal kabul, satın alma, sipariş, cari hesap, fason takip ve raporlama süreçlerini tek modüler çekirdek altında yöneten, isteğe bağlı yerel AI ve grafik projeksiyon servisleriyle genişleyebilen kurumsal uygulamadır.

> **Veri Sahipliği İlkesi:** Faz A’da birincil işletme kayıtlarının tek otoritesi Cloud Firestore’dur (yerel çevrimdışı modda tarayıcı `localStorage`). AI veritabanı (`ai-postgres`) ve ilişkisel grafik (`LadybugDB`) çekirdek verinin sahibi değildir; AI/grafik servisleri kapalıyken tüm stok, sipariş ve cari işlemleri kesintisiz çalışır.

---

## 1. Ön Koşullar

| Araç | Sürüm | Zorunluluk |
|---|---|---|
| **Bun** (tek paket yöneticisi & kilit dosyası: `bun.lock`) | `1.4.5` | Zorunlu |
| **Node.js** (test koşucusu & Angular CLI) | `22.x` | Zorunlu |
| **Rust + Cargo** (`wasm32-unknown-unknown` hedefi, `rust-toolchain.toml`) | `stable` | WASM & Rust CLI derlemesi için |
| **Docker Desktop / Compose** | `24+` | Yalnızca yerel PostgreSQL + AI profili için |

---

## 2. Temiz Kurulum ve Yerel Başlatma

Depoda yalnızca **`bun.lock`** kullanılır (`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml` kullanılmaz):

```bash
# 1. Bağımlılıkları kilit dosyasına sadık kalarak yükle
bun install --frozen-lockfile

# 2. Geliştirme sunucusunu başlat (http://localhost:3000)
bun run dev

# 3. Üretim derlemesi al (çıktı: dist/index.html)
bun run build
```

Rust kurulu makinelerde WebAssembly motorunu ve yerel CLI aracını derlemek için:

```bash
bun run build:wasm
bun run verify:wasm
bun run build:cli
```

---

## 3. Çalışma Profilleri

| Profil | Zorunlu Servisler | Veri Kaynağı | Ortam Değişkeni Sahibi | Sağlık Doğrulaması |
|---|---|---|---|---|
| **1. Yalnız Çekirdek Operasyon (Varsayılan / Faz A)** | Angular SPA (`bun run dev` veya `dist/`) | Cloud Firestore (Google oturumu açıkken) veya yerel tarayıcı modu | Uygulama ekibi (`firebase-applet-config.json` — depoya commit edilmez) | `http://localhost:3000` (`200 OK`) |
| **2. Çekirdek + Yerel AI (`docker compose --profile ai`)** | `core-postgres` (`:5432`), `ai-postgres` (`:5433`), `ai-service` (`:8010`), `graph-service` (`:8020`), `event-worker` | İzole Docker volume’ları (`core_pgdata`, `ai_pgdata`, `ladybug_data`) | Operasyon / AI sorumlusu (`.env` ← `.env.example`) | `GET http://127.0.0.1:8010/api/health/ai`, `GET http://127.0.0.1:8020/api/health/graph` |
| **3. Demo / Önizleme (Sentetik Veri)** | Angular SPA | Yalnızca sentetik test verisi (gerçek stok/cari verisi kullanılmaz) | Geliştirici / QA | Aşağıdaki sentetik ilk fiş adımı |

### Yerel AI Profilini Başlatma (Opsiyonel)

```bash
cp .env.example .env
# .env içinde en az CORE_DB_PASSWORD ve AI_DB_PASSWORD değerlerini tanımlayın
docker compose --profile ai up --build -d
```

> **Olay Köprüsü ve Kalıcı AI Yönetişimi (Dalga D):** `services/event-worker/handlers/firestore_bridge.py` sürümlü olay zarfı (`eventVersion = 1`) ile Firestore → PostgreSQL idempotent aktarımı, `source_version` monotonluk koruması, üstel geri çekilme ve DLQ (`database/core/002_outbox_bridge_hardening.sql`) sağlar. `services/ai-service` kalıcı `ActionGatewayStore` (`database/ai/003_gateway_rag_persistence.sql`), kapsam/RBAC araç koruması ve RAG tazelik/yetki süzgeci uygular.

---

## 4. Sentetik Veri ile İlk Mal Kabul / Stok Hareketi Fişi

1. `bun run dev` ile uygulamayı `http://localhost:3000` adresinde açın.
2. **Stoklar → Stok Hareket Sihirbazı** (veya **Mal Kabul**) sekmesine geçin.
3. Sentetik bir ürün kodu oluşturun (ör. `SYN-001` — `Test Çelik Profil`, birim `Adet`, başlangıç `0`).
4. **Giriş** hareketiyle `10` adet sentetik kabul fişi kaydedin.
5. Stok kartı bakiyesinin `+10` arttığını ve hareket defterinde ilgili fiş numarasıyla kaydın oluştuğunu doğrulayın.

---

## 5. Gerçek Test ve Kalite Komutları

```bash
# TypeScript tip denetimi
bun run typecheck

# Sıfır-test kapılı birim, sözleşme ve yedekleme/mutabakat tatbikat testleri
bun run test:ci

# Python olay köprüsü, kalıcı Action Gateway, RAG ve graf doğrulama testleri
python3 -m unittest -v \
  services/event-worker/tests/test_outbox_bridge_and_graph.py \
  services/ai-service/tests/test_gateway_rag_d2.py

# Mimari katman, dosya boyutu, doğrudan yazma kapısı ve döngüsel bağımlılık denetimi
bun run check:arch

# Kod tabanı indeks güncelliği denetimi
bun run index:check

# Rust format, clippy, birim testleri ve gerçek WASM smoke testi (Rust kurulu ortamda)
bun run check:rust && bun run build:wasm && bun run verify:wasm

# Tüm kalite kapıları
bun run check:all
```

> **Not:** `src/assets/wasm/siparis_engine.wasm` ikilisi derlenmediyse `bun run test:ci` içindeki 8 WASM parite testi ve `bun run verify:wasm` kasıtlı olarak başarısız olur (sessiz geçiş yapılmaz).

---

## 6. Mimari, Alan ve İşletim Belgeleri

- **Dokümantasyon Portalı & Güvenlik:** [`docs/README.md`](./docs/README.md), [`docs/security/README.md`](./docs/security/README.md)
- **Geliştirme Yönetişimi & Mimari Kurallar:** [`AGENTS.md`](./AGENTS.md), [`AI_WORKFLOW.md`](./AI_WORKFLOW.md), [`AI_CHANGE_PROTOCOL.md`](./AI_CHANGE_PROTOCOL.md)
- **Mimari Karar Kayıtları (ADR):** [`docs/adr/README.md`](./docs/adr/README.md)
- **Alan Kuralları (Stok & Finans):** [`docs/domain/STOCK_LIFECYCLE_AND_RECONCILIATION.md`](./docs/domain/STOCK_LIFECYCLE_AND_RECONCILIATION.md), [`docs/domain/FINANCIAL_DOCUMENTS_AND_CURRENCY.md`](./docs/domain/FINANCIAL_DOCUMENTS_AND_CURRENCY.md)
- **İşletim Runbook Seti (DLQ, Graf, Yedekleme/Mutabakat, Rollback):** [`docs/runbooks/README.md`](./docs/runbooks/README.md)
- **Veri Sahipliği ve Yazma Otoritesi Matrisi:** [`docs/ai-bi/DATA_OWNERSHIP_MATRIX.md`](./docs/ai-bi/DATA_OWNERSHIP_MATRIX.md)
- **Kod Tabanı İndeks, Tam Ağaç Grafiği ve AI Asistan Merkezi:** [`docs/codebase/INDEX.md`](./docs/codebase/INDEX.md), [`docs/codebase/AI_ASSISTANT_INDEX.md`](./docs/codebase/AI_ASSISTANT_INDEX.md), [`docs/codebase/graphs/REPOSITORY_TREE_GRAPH.md`](./docs/codebase/graphs/REPOSITORY_TREE_GRAPH.md)
- **Envanter ve AISRP Belgeleri:** [`docs/architecture/INVENTREE_ARCHITECTURE.md`](./docs/architecture/INVENTREE_ARCHITECTURE.md), [`docs/aisrp/AISRP_ARCHITECTURE.md`](./docs/aisrp/AISRP_ARCHITECTURE.md)
- **Dağıtım ve CI Yapılandırması:** [`.github/workflows/ci.yml`](./.github/workflows/ci.yml), [`vercel.json`](./vercel.json), [`docker-compose.yml`](./docker-compose.yml)
