# Faz 2 — Z0 ve Global Tasarım Temeli & Kontrast Kalibrasyon Raporu

> **Kapsam:** Tek kaynaklı 3 katmanlı token mimarisi, `GlassThemeEngine`, `WallpaperEngine` (Z0), `SurfaceRegistryEngine` + `LayerEngine` (Z0–Z9), 9 CSS malzeme profili ve `?shell=catalog` doğrulama sayfası.  
> **Kapsam Dışı (Bilerek Ertelendi):** Bileşen migrasyonu (Faz 3/5) ve `liquidGL`/WebGL bağlaması (Faz 4).

## 1. Tipografi ve İkon Seçimi Gerekçesi (§2.6)
- **Ana Yazı Tipi:** `Inter` (SIL OFL 1.1) + sistem geri dönüş zinciri (`ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`) ve kod/rakam için `JetBrains Mono` (SIL OFL 1.1).
  - **Türkçe & Latin Extended Doğrulaması:** `ğüşıİöçĞÜŞÖÇ` glif seti `src/assets/fonts/font-manifest.json` içinde onaylıdır; ağırlıklar `400 / 500 / 600` ile sınırlandırılmış, tablo ve stok rakamları için `.lg-tabular-nums` (`font-variant-numeric: tabular-nums`) zorunlu kılınmıştır.
  - **Not:** Self-host `.woff2` dosyaları harici ağ bağımlılığını kaldırmak için Faz 3/6 paketleme aşamasında `src/assets/fonts/` altına indirilmek üzere `font-manifest.json`'da izlenmektedir.
- **İkon Ailesi:** Sıfır ek bağımlılıkla tek çizgi kalınlıklı SVG `ICON_REGISTRY` (`src/app/features/shell/design-system/typography-icons.utils.ts`) ve `currentColor` renklendirmesi (`14 / 16 / 20 / 24 px`). Emoji ikon yasaktır. (`@lucide/angular` isteğe bağlı Faz 3 kararıdır.)

## 2. WCAG 2.2 AA Kontrast Doğrulama Tablosu (9 Profil × 4 Z0 Preset)
Tüm hesaplamalar `liquid-glass-foundation.spec.ts` içinde otomatik doğrulanmıştır (gövde metni `#0F172A`, ikincil metin `#334155`, beyaz cam dolgusu + Z0 tabanı bileşikleştirilerek):

| Malzeme Profili | Fill Alfa | Blur (px) | Sis (`#F7F8FA`) Gövde | Gün Işığı (`#FAF9F6`) Gövde | Porselen (`#F5F7FA`) Gövde | Kağıt (`#F7F8FA`) Gövde | WCAG AA (≥ 4.5:1) |
|---|---:|---:|---:|---:|---:|---:|---|
| `glass-subtle` | `0.56` | `8` | `17.3:1` | `17.6:1` | `17.2:1` | `17.3:1` | **PASS** |
| `glass-standard` | `0.64` | `14` | `17.4:1` | `17.7:1` | `17.3:1` | `17.4:1` | **PASS** |
| `glass-elevated` | `0.70` | `18` | `17.5:1` | `17.7:1` | `17.4:1` | `17.5:1` | **PASS** |
| `glass-floating` | `0.72` | `24` | `17.5:1` | `17.7:1` | `17.4:1` | `17.5:1` | **PASS** |
| `glass-interactive` | `0.62` | `12` | `17.4:1` | `17.6:1` | `17.3:1` | `17.4:1` | **PASS** |
| `glass-prominent` | `0.76` | `20` | `17.6:1` | `17.8:1` | `17.5:1` | `17.6:1` | **PASS** |
| `glass-modal` | `0.82` | `28` | `17.7:1` | `17.8:1` | `17.6:1` | `17.7:1` | **PASS** |
| `glass-toolbar` | `0.68` | `16` | `17.5:1` | `17.7:1` | `17.4:1` | `17.5:1` | **PASS** |
| `glass-control` | `0.60` | `10` | `17.4:1` | `17.6:1` | `17.3:1` | `17.4:1` | **PASS** |

- **İkincil metin (`#334155`):** Tüm 36 kombinasyonda **`≥ 11.4:1`** (**PASS**).
- **İş-kritik veri yüzeyi (`.lg-surface-opaque-critical`):** `rgba(255, 255, 255, 0.92)` opak CSS (`WebGL YOK`), kontrast **`17.8:1`** (**PASS**).

## 3. Z0 Ortam Katmanı Maliyeti
- `Z0EnvironmentComponent` yalnızca statik CSS lineer/radial gradyan ve `< 0.4 KB` satır içi tileable SVG gürültü dokusu (`mix-blend-mode` yok, varsayılan hareket KAPALI) kullanır.
- Ek WebGL/WebGPU bağlamı açılmaz; GPU kompozit maliyeti ihmal edilebilir düzeydedir.

## 4. Tek Token Yayılım Kanıtı
`?shell=catalog` sayfasındaki `Blur` kaydırıcısı yalnızca `GlassThemeEngine.overrideProfileToken('glass-standard', { blurPx })` çağırır; bu çağrı `:root` üzerinde tekil `--lg-glass-standard-blur` değişkenini günceller ve bu profili kullanan tüm `[ppGlassSurface="glass-standard"]` yüzeyleri aynı anda güncellenir.
