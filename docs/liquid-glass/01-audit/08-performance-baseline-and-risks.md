# 1.9 Başlangıç Performans Ölçümü & 1.10 Risk Kaydı ve Karar Listesi

## 1.9 Başlangıç Performans Ölçümü (Baseline)
- **Ölçüm Ortamı:** Linux VM (`Ubuntu 24.04`, Node `v22.23.5`, Angular CLI `21.x`, `npm run build --configuration production`).
- **Üretim Bundle Boyutları (`dist/`, son üretim derlemesinden ölçüldü):**
  - **İlk Yük Toplamı (Initial Total):** `4.88 MB` ham / **`1.01 MB` tahmini aktarım (gzip/brotli)** (`main`: `768.35 kB`, ortak chunk'lar: `220.45 kB`, `styles.css`: `17.47 kB`).
  - **Lazy Chunk'lar:** `html2canvas` (`38.94 kB`), `index-es` (`47.35 kB`), `purify-es` (`11.48 kB`), `jspdf` / `autotable` (`< 8 kB`).
  - **Not:** Mevcut `main` paketi (`768.35 kB` transfer) halihazırda ağırdır; Liquid Glass entegrasyonu **ilk yükü ağırlaştırmamalı**, `liquidGL` kesinlikle **lazy dynamic import** ile yalnızca etkinleştirildiğinde yüklenmelidir.
- **Lighthouse / FPS / Bellek:**
  - **Lighthouse skoru:** `ölçülemedi` (sanal ortamda Chrome Lighthouse CLI çalıştırılmadı).
  - **2–3 temsilci ekranda canlı FPS ve GPU bellek izi:** `ölçülemedi` (tarayıcı sanal alanında `page.evaluate` / Performance trace API'si kapalı; Faz 4/5'te gerçek tarayıcı profili alınacaktır).
  - **Doğrulanan Canlı Tarayıcı Gözlemi (`http://127.0.0.1:4173/?shell=workspace`):** 7 görünüm boyutunda (`320x640` → `1920x1080`) `0` konsol hatası, `0` yatay sayfa taşması.

### Önerilen Performans Bütçeleri (Gerekçeli)
| Metrik | Önerilen Hedef / Sınır | Gerekçe |
|---|---|---|
| **Aktif eşzamanlı WebGL/WebGPU yüzeyi (`N`)** | **En fazla `3`** (varsayılan: Üst Çubuk, Alt Dock, Aktif/Öne Çıkan Yüzey) | `liquidGL` paylaşılan canvas kullansa da her ek lens tam ekran arka plan dokusu örneklemesi ve blur geçişi ekler; `N ≤ 3` iş dizüstü bilgisayarlarında 60 FPS'i korur. |
| **İlk yük gzip/transfer bundle artış tavanı** | **≤ `+15 kB` (CSS tokenlar + çekirdek servisler)**; `liquidGL` **0 kB ilk yükte** (lazy chunk ≤ `45 kB` gzip) | Mevcut ilk yük zaten `1.01 MB`; görsel efekt paketi ilk açılışı bloklamamalıdır. |
| **FPS Hedefi** | Etkileşimlerde **60 FPS**, kısıtlı/düşük güç cihazlarda **≥ 30 FPS** | Pencere sürükleme/tablo kaydırma iş akışını yavaşlatmamalıdır. |
| **Düşük Güç & Fallback Eşikleri** | Uzun görev `> 100 ms` veya `prefers-reduced-motion` / `prefers-reduced-transparency` / `webglcontextlost` → **anında CSS / Opak fallback** | Görsel efekt hiçbir zaman ERP kullanılabilirliğini riske atamaz. |

## 1.10 Risk Kaydı ve Kullanıcı Karar Listesi

| ID | Risk | Olasılık | Etki | Azaltma |
|---|---|---|---|---|
| **R-01** | `liquidGL` `snapshot: "body"` büyük ERP tablolarını rasterize ederek CPU/bellek sıçramasına yol açar | Yüksek | Yüksek | Snapshot yalnızca `Z0` ortam katmanına (`#pp-z0-env`) bağlanır; iş tabloları dışlanır. |
| **R-02** | `liquidGL.js` içinde WebGL `webglcontextlost` ve `prefers-reduced-motion` kontrolü yok | Yüksek | Yüksek | `LiquidGlassEngine` ve `AccessibilityEngine` bu olayları dışarıdan dinleyip anında CSS fallback'e geçer. |
| **R-03** | Mevcut `?shell=workspace` varsayılanı koyu grafit (`#0f141e`), yeni şartname açık beyaz Z0 (`#F7F8FA`) istiyor | Kesin | Orta | Faz 2'de varsayılan tema açık yumuşak beyaz (`light-soft`) yapılıp koyu grafit ikincil tema olarak korunur. |
| **R-04** | Safari/Firefox'ta `glasscn` SVG `backdrop-filter: url(#f)` çalışmıyor | Kesin | Orta | CSS `backdrop-filter: blur() saturate()` tüm tarayıcılarda birincil temiz geri dönüş olarak tasarlanır. |
| **R-05** | 243 bileşenin aynı anda dönüştürülmesi regresyon ve satır limiti ihlali yaratır | Orta | Yüksek | Faz 3–5'te yalnızca kabuk ve ortak primitiflerle başlanır; iş-kritik tablolar opak CSS kalır. |

### Faz 2 Öncesi Kullanıcıdan Gereken Kararlar
1. **Varsayılan Tema Geçişi:** Mevcut `?shell=workspace` varsayılanı olan Koyu Grafit yerine, yeni Premium Tasarım Şartnamesi §B uyarınca **Açık Yumuşak Beyaz (`#F7F8FA` Z0)** varsayılan tema olsun mu (Koyu Grafit seçilebilir ikinci tema olarak kalsın mı)?
2. **İkon Seti:** Mevcut `Material Icons` (`mat-icon`) yerine tek aileli ve 1.5px çizgi tutarlılığı için **`@lucide/angular`** kurulumunu Faz 2/3'te onaylıyor musunuz, yoksa mevcut sıfır-bağımlılık SVG `ICON_REGISTRY` genişletilerek mi devam edilsin?
3. **Animasyon Paketleri:** `motion` (layout/spring geçişleri için) paketini Faz 3/4'te eklememizi ister misiniz, yoksa yalnızca CSS + Angular-native geçişlerle mi ilerleyelim?
4. **LiquidGL Paket Stratejisi:** Faz 4'te `liquid-gl@3.0.0` npm bağımlılığı olarak mı eklensin, yoksa sabitlenmiş `references/frontend-design/liquidGL/package/liquidGL.js` üzerinden lazy-import adaptörü ile mi yüklensin?
