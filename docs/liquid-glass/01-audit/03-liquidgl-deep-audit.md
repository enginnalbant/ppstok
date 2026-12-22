# 1.3 LiquidGL Derin Analizi (`references/frontend-design/liquidGL`)

> **Sabitlenen Commit:** `88f681ab7035fd55b04f63edff1841e32c4199e9` (`main`, `v3.0.0`, 2026-10-01)  
> **Paket Kimliği (`package/package.json:1-39`):** `liquid-gl@3.0.0`, ESM (`"type": "module"`), sıfır çalışma zamanı bağımlılığı, giriş noktaları `./liquidGL.js` (`8.987` satır) ve `./liquidGL-helper.js` (yalnızca dev GUI).

## 1. Dizin Ağacı ve Dağıtım Biçimi
- `package/liquidGL.js` (`8.987` satır) — Tek dosya ESM/UMD çekirdek motoru (`export default liquidGL` satır `8987`; `window.liquidGL` satır `8707`).
- `package/liquidGL-helper.js` — Opsiyonel geliştirici ayar paneli (üretimde dışlanmalı).
- `scripts/` — Demo sayfalarının kullandığı kopya betikler.
- `demos/` (10 HTML demo) & `assets/` (`audio/`, `fonts/`, `images/`, `videos/`) — **MIT LİSANSI DIŞI**, kopyalanamaz (`LICENSE:25-33`).

## 2. Render Hattı, Shader'lar ve DOM Etkileşimi
- **Yerleşik DOM Rasterizer (`liquidGL.js:338-2268`):** WebGL güvenlik kısıtları canlı ekran piksellerini okumaya izin vermediği için `liquidGL`, hedef `snapshot` (`body`) DOM ağacını `Painter` (`satır 1218-1939`) ve `rasteriseAsync` (`satır 2234`) ile kendi offscreen 2D canvas'ına çizer (parçalı bütçeli boyama `paintChunked` `satır 2203`). CSS animasyonlarını otomatik yakalamaz; dinamik elemanlar `liquidGL.registerDynamic()` (`satır 8865`) ile kaydedilir, `<video>` elemanları otomatik taranır (`uploadScaledVideo`, `satır 2891`).
- **Arka Uç Zinciri:** `WebGPUBackend` (`satır 4017`, `navigator.gpu.requestAdapter()` `satır 4024`) → `WebGLBackend` (`satır 2932`, WebGL2 / WebGL1) → CSS `backdrop-filter` geri dönüşü.
- **Paylaşılan Canvas ve Çoklu/Yığılı Lensler:** `liquidGLRenderer` (`satır 5460`) birden fazla `liquidGLLens` (`satır 7839`) örneğini tek paylaşılan canvas üzerinde çizer; `zIndex` ile yığılı lens (`_stackTexture`, `satır 4967`) destekler.
- **Shader Uniform Listesi (`WebGLBackend`, `satır 2976-2995` ve WGSL eşdeğeri `satır 3748+`):**
  - `u_refraction` (`2976`), `u_aberration` (`2977`), `u_bevelDepth` (`2978`), `u_bevelWidth` (`2979`), `u_frost` (`2980`), `u_specular` (`2983`), `u_tiltX`/`u_tiltY` (`2986-2987`), `u_magnify` (`2988`), `u_tint` (`2991`), artı `cornerNormal` (`3016-3024`), `offsetAmt` (`3067`), `chroma` (`3096`) ve fluid etkileşim (`_fluid`, `5248-5284`).
- **Konfigürasyon Seçenekleri (`package/README.md:224-250`):**
  - `engine` (`'auto'`), `snapshot` (`'body'`), `target` (`'.liquidGL'`), `resolution` (`2.0`, 0.1–3.0), `zIndex` (`undefined`), `content` (`undefined`), `refraction` (`0.01`, 0–1), `aberration` (`0`, 0–1), `bevelDepth` (`0.08`, 0–1), `bevelWidth` (`0.15`, 0–1), `frost` (`0`, px), `shadow` (`true`), `specular` (`true`), `reveal` (`'fade'`), `tilt` (`false`), `tiltFactor` (`5`), `tiltEase` (`400`), `draggable` (`false`), `interaction` (`'none'|'fluid'`), `interactionStrength` (`0.5`), `interactionRadius` (`0.35`), `interactionViscosity` (`0.65`), `magnify` (`1`), `tint` (`null`), `helper` (`false`), `on: { init, dragstart, drag, dragend }`.
- **Yaşam Döngüsü ve Kritik Eksikler:**
  - `lens.destroy()` (`7856`) ve `renderer.destroy()` (`5929`), `ResizeObserver` (`5208, 5561, 7949`), `visibilitychange` (`6551`), `setTint()` (`8090`), `setDraggable()` (`8097`).
  - **ÖNEMLİ EKSİK 1 — WebGL Context Loss:** `liquidGL.js` içinde `webglcontextlost` dinleyicisi **YOK** (`0` eşleşme). Yalnızca WebGPU için `device.lost.then(...)` (`4027, 4093`) mevcut.
  - **ÖNEMLİ EKSİK 2 — Erişilebilirlik:** `prefers-reduced-motion` veya `prefers-reduced-transparency` kontrolü **YOK** (`0` eşleşme).
  - **ÖNEMLİ EKSİK 3 — Performans Maliyeti:** `snapshot: "body"` rasterizasyonu büyük ERP DOM ağaçlarında (binlerce tablo hücresi) yüksek CPU/bellek maliyeti doğurabilir; PPSTOK'ta snapshot kapsamı kesinlikle `Z0` duvar kâğıdı veya sınırlandırılmış kapsayıcı ile daraltılmalıdır.

## 3. LiquidGL Yetenek Matrisi (22 Yetenek — Kanıtlı)
| # | Yetenek | Durum | Kanıt (`liquidGL.js` / `README.md`) | Angular Entegrasyon Notu |
|---|---|---|---|---|
| 1 | Arka plan örnekleme | **VAR** | `liquidGL.js:1218-2234` (`Painter`, `rasteriseAsync`) | Snapshot hedefini `body` yerine `Z0` ortamına sınırlayarak ERP tablo taramasını önle. |
| 2 | Kırılma (refraction) | **VAR** | `liquidGL.js:2976, 3067, 3085` (`u_refraction`) | Profil başına düşük değer (`0.004–0.015`); metin okunurluğu korunur. |
| 3 | Distorsiyon / kromatik sapma | **VAR** | `liquidGL.js:2977, 3096, 3107` (`u_aberration`) | Varsayılan `0` (kapalı); yalnızca özel vurguda üst sınırla açılır. |
| 4 | Blur (frost) | **VAR** | `liquidGL.js:2980, 3098-3099` (`u_frost`) | Profil tablosundaki `6–28px` aralığına kalibre edilir. |
| 5 | Saydamlık (opacity/alpha) | **KISMİ** | `liquidGL.js:224, 2991` (`parseTintColor`, `u_tint` alfa) | Doğrudan `opacity` değil tint alfası üzerinden; CSS dolgu katmanıyla birleştirilir. |
| 6 | Işık geçirgenliği | **KISMİ** | `liquidGL.js:2988, 3082` (`u_magnify`, tint çarpımı) | Gerçek fiziksel saçılım yok; tint + frost + CSS inner-highlight kombinasyonu kullanılır. |
| 7 | Kenar highlight (bevel) | **VAR** | `liquidGL.js:2978-2979, 3041, 3067` (`u_bevelDepth/Width`) | 1px CSS üst kenar vurgusu ile birleştirilerek Premium §C sağlanır. |
| 8 | Yüzey yansıması | **KISMİ** | `liquidGL.js:2983, 3143` (`u_specular`) | Sabit/zamanlı specular ışık var; ortam küp haritası (envmap) yok → CSS/SVG fallback. |
| 9 | Specular highlight | **VAR** | `liquidGL.js:2983, 3143, 3699` | `prefers-reduced-motion` etkinse `specular: false` yapılmalı. |
| 10 | Derinlik algısı | **VAR** | `liquidGL.js:2269, 3067, 4967` (bevel + shadow + stacked) | Z0–Z9 katman ve gölge tokenlarıyla desteklenir. |
| 11 | Kenarlık (1px border) | **KISMİ** | `liquidGL.js:1731` (snapshot içi), hedef kenarlık CSS'te | 1px gradient/highlight kenarlık CSS bileşen katmanında tutulur. |
| 12 | Gölge (shadow) | **VAR** | `liquidGL.js:2269-2390` (`LiquidShadowCache`) | Token gölgeleriyle çakışmaması için tek kaynak kuralı uygulanır. |
| 13 | Etkileşim geri bildirimi | **VAR** | `liquidGL.js:2986-2987` (tilt), `5248-5284` (fluid), `8097` (drag) | ERP'de `tilt`/`fluid` varsayılan kapalı; hover/focus CSS ile verilir. |
| 14 | Yoğunluk kontrolü | **VAR** | `liquidGL.js:8090` (`setTint`), `README.md:229-249` | `GlassThemeEngine` token değişimini `setTint`/parametre güncellemesine bağlar. |
| 15 | Çoklu yüzey | **VAR** | `liquidGL.js:5460, 5911` (`this.lenses`, paylaşılan canvas) | `PerformanceEngine` aktif GPU lens sayısını bütçeyle (`≤ 3`) sınırlar. |
| 16 | Dinamik kayıt | **VAR** | `liquidGL.js:8865` (`registerDynamic`) | `SurfaceEngine` yalnızca kayıtlı bileşenleri geçirir. |
| 17 | Resize uyumu | **VAR** | `liquidGL.js:5208, 5561, 7949` (`ResizeObserver`) | Angular change detection dışında (`runOutsideAngular`) çalıştırılır. |
| 18 | Görünürlük (tab hidden) | **VAR** | `liquidGL.js:6551` (`visibilitychange`) | Arka plan sekmesinde render döngüsü durdurulur; ekran dışı lensler için `IntersectionObserver` adaptörde eklenir. |
| 19 | Yok etme / temizlik | **VAR** | `liquidGL.js:5929, 7856` (`destroy()`) | Angular `DestroyRef.onDestroy()` içinde deterministik çağrılır. |
| 20 | Context loss yönetimi | **KISMİ** | WebGPU `device.lost` (`4027, 4093`); WebGL `webglcontextlost` **YOK** | Adaptör WebGL `webglcontextlost` olayını dinleyip CSS fallback'e geçmelidir. |
| 21 | CSS Fallback | **VAR** | `README.md:30, 226`, `liquidGL.js:2537-2557` | WebGPU/WebGL yoksa kalıcı CSS cam profilleri devreye girer. |
| 22 | Reduced-effects / a11y | **YOK** | `liquidGL.js` içinde `prefers-reduced-motion` / `transparency` yok | `AccessibilityEngine` reduced-effects/reduced-motion/transparency modunda LiquidGL'yi tamamen baypas edip opak CSS kullanır. |
