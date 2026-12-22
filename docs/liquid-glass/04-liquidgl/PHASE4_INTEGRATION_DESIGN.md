# Faz 4 — LiquidGL Entegrasyonu: Tasarım, Eşleme ve Benchmark Durumu

## 4.1 Entegrasyon kararları
| Karar | Seçim | Gerekçe |
|---|---|---|
| Bağlama | `liquid-gl@3.0.0` npm paketi, **ince Angular sarmalayıcı** (`LiquidGlassRuntimeEngine` → framework-free `LiquidGlassCore`) | MIT, sıfır bağımlılık; kaynak uyarlaması bakım yükü getirir. Paket lazy `import()` (41 kB ayrı chunk). |
| Zone | `NgZone.runOutsideAngular` (lens oluşturma + rAF örnekleyici) | Change detection tetiklenmez; yalnızca tier değişiminde `zone.run`. |
| SSR | `isPlatformBrowser` + `typeof window` korumaları | Sunucuda lens oluşmaz. |
| Context | liquidGL tek paylaşılan canvas/renderer kullanır (audit §2, `liquidGL.js:5460`); çoklu lens aynı renderer üzerinde → **ayrı GL context açılmaz**. Üst sınır 3 lens. | GPU kaynak çoğalması yok. |
| Örnekleme | `snapshot: '#pp-z0-env'` (yalnız Z0 ortamı); ERP DOM'u rasterize edilmez | `body` snapshot tablo hücrelerinde CPU/bellek riski (audit §2 Eksik 3). |

## 4.2 Motor
`engine/liquid-glass-core.ts`: `registerSurface / updateSurface / unregisterSurface / setGlobalIntensity / setQualityTier / pause / resume / clear / dispose`, `Map` kaydı, birleştirilmiş (coalesced) dirty-flag `reconcile`, öncelik sırasına göre bütçe, iptal edilen asenkron oluşturmalarda “stale handle” yok edilir, sayaçlar (`created/destroyed/live`).
Sarmalayıcı: `IntersectionObserver` (görünmeyen yüzey → lens yok edilir), `visibilitychange` (sekme gizli → pause), rAF örnekleyici **yalnız ≥1 lens varken** çalışır.
Dürüst notlar:
- liquidGL render döngüsünü **kendisi** yönetir; motor ayrı bir render döngüsü çalıştırmaz. “Döngü durur” garantisi = tüm lensler `destroy()` edilir (test: live handle = 0).
- `ResizeObserver` liquidGL içinde var (`:5208, 5561, 7949`); adaptörde ikinci bir RO yok.
- WebGL `webglcontextlost` liquidGL'de **yok** → adaptör canvas'lara dinleyici bağlar, lensleri yok eder, Tier 1'e düşer. **Otomatik geri yükleme yok (Planlı)**: kullanıcı “Efektler”i yeniden seçince yeniden kurulur.
- WebGPU `device.lost` liquidGL içinde işleniyor; adaptör ayrıca gözlemlemiyor.

## 4.3 Profil → LiquidGL eşlemesi (`engine/lens-params.utils.ts`)
| PPSTOK | liquid-gl | Aralık | Not |
|---|---|---|---|
| `refraction` × yoğunluk | `refraction` | 0–1 (0.004–0.012) | Okunabilirlik için düşük |
| `blurPx` | `frost` | `min(blurPx,18)·(0.5+0.5k)` | |
| — | `bevelDepth` | 0.08·k | `bevelWidth` 0.14 sabit |
| Tier 3 ∧ ¬reduced-motion | `specular` | bool | Tier 2'de kapalı |
| Tier | `resolution` | 1.25 / 0.75 | |
| `fillAlpha, borderAlpha, topHighlight, shadow, tint` | **eşdeğer yok → CSS** | | `shadow:false`, `tint:null` |
| `distortion` | `aberration:0` | | kapalı |
Sabit kapalı: `tilt, draggable, interaction:'none', magnify:1, reveal:'none'`. Hover/press modülasyonu liquidGL'de yok → CSS. **Kalibrasyon (ekran görüntüsü öncesi/sonrası) YAPILMADI** — tarayıcı alt ajanı kotası bitti; değerler Faz 2 token'ları ve README aralıklarına dayalı hipotezdir.

## 4.4 Kalite seviyeleri
| Tier | İçerik | Maks GL lens |
|---|---|---|
| 3 | Tam LiquidGL | 3 |
| 2 | Düşük çözünürlük, specular kapalı | 1 |
| 1 | CSS `backdrop-filter` + highlight | 0 |
| 0 | Opak CSS | 0 |
Yetenek tespiti: WebGL/WebGL2, `backdrop-filter`, reduced-motion/transparency, `deviceMemory`, `hardwareConcurrency`, `saveData`. Battery API ve OffscreenCanvas **kullanılmıyor** (gerek yok / desteği tutarsız). Histerezis: 60 kare penceresi; 2 kötü pencere (>24 ms) → −1 tier; 5 iyi pencere (<15 ms) + 30 sn bekleme → +1 (tavanı aşmaz). Öncelik: modal 100 > odaklı pencere 80 > yüzen 50 > diğer 10; `businessCritical` hiçbir tier'da GL almaz. Kullanıcı ayarı: Görünüm Stüdyosu → “Efektler: Tam / Azaltılmış / Kapalı / Otomatik”.

## 4.5 Bileşen bağlama
| GL uygun | Yalnız CSS |
|---|---|
| Window, Dockbar, Header/Toolbar, Floating panel, Modal, Popover | Card, Table/DataGrid, Form, List |
Mevcut kablolama: shell header+dock `attachSurface` ile motora kayıtlı (kayıt noktası tek). `GlassSurfaceDirective → motor` otomatik köprüsü **Planlı** (Faz 5 modül geçişiyle birlikte); şu an yalnız shell yüzeyleri GL.

## 4.6 MotionEngine sahiplik matrisi
Tek kaynak: `engine/motion-ownership.utils.ts` (+ çakışma testi). Özet: hover/focus/popover → CSS; pencere aç/kapat/snap + dock magnify → motion; liste stagger (dekoratif) → anime.js; lens uniform'ları → yalnız LiquidGlassEngine; Z0 shader → three motoru.

## 4.7 Benchmark — durum
**Ölçülmedi (Planlı):** fps / p95 kare süresi / GPU-JS bellek / 30 dk idle / tier geçiş gecikmesi. Neden: tarayıcı alt ajanı kotası doldu; headless Chromium zaten gerçek GPU değildir. Ölçülen: yalnız birim/sızıntı testleri ve üretim paket boyutu (aşağıdaki rapor). Faz 1 bütçesiyle kıyas yapılmadı.
