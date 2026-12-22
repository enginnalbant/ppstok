# 1.5 PPSTOK Mevcut Durum Denetimi

## 1. Bağımlılıklar ve Sürümler (`package.json:4-71`)
| Paket / Araç | Sürüm | Durum |
|---|---|---|
| Angular (`@angular/core`, `common`, `forms`, `platform-browser`, `build`, `cli`) | `^21.0.0` | Kurulu (Standalone + Signals) |
| `@angular/cdk` & `@angular/material` | `^21.0.0` | Kurulu (Overlay/CDK hazır) |
| TypeScript | `~5.9.2` | Kurulu (`tsc --noEmit -p tsconfig.app.json`) |
| RxJS | `~7.8.0` | Kurulu |
| Tailwind CSS (`@tailwindcss/postcss`) & PostCSS | `^4.3.1` / `^8.5.15` | Kurulu (`src/styles.css:1`) |
| `motion`, `animejs`, `three`, `liquid-gl`, `@lucide/angular` | **Kurulu değil** | `package.json` içinde yok; Faz 2–4'te gerekçeli onay ile eklenir veya CSS/Angular-native kalır. |
| Test / Derleme / Paket Yöneticisi | Node `22.x` (`node --test` + `ts-resolve-hook.mjs`), Bun `1.4.5`, Angular Build | `test:ci` (`342/342`), `check:arch`, `verify:frontend-governance` aktif |

## 2. Stil Mimarisi ve Mevcut Tokenlar
- **Giriş (`src/styles.css:1-112`):** Tailwind v4 + `./styles/design-tokens.css` + `./styles/glass-materials.css`.
- **Mevcut Tema / Z0 Farkı (KRİTİK BULGU):**
  - Mevcut `src/styles/design-tokens.css` ve `z0-wallpaper-engine.utils.ts` varsayılan teması **Koyu Grafit (`dark-graphite`, `#0f141e`)** olarak ayarlıdır.
  - Yeni **Premium Tasarım Şartnamesi (§B)** ise varsayılan Z0 için **açık, yumuşak beyaz ailesi (`#F7F8FA`, `#FCFCFD` → `#F1F3F6`, `#FAF9F6`, `#F5F7FA`)** istemektedir. Faz 2'de varsayılan tema/token kalibrasyonu açık beyaz aileye hizalanacaktır.
- **Mevcut Malzeme Sınıfları (`src/styles/glass-materials.css`):** `pp-glass-clear`, `pp-glass-frosted`, `pp-glass-subtle`, `pp-glass-liquid`, `pp-glass-solid` tanımlıdır; ancak şartnamedeki **9 profil** (`glass-subtle`, `standard`, `elevated`, `floating`, `interactive`, `prominent`, `modal`, `toolbar`, `control`) henüz 1:1 tanımlı değildir.
- **Z-Index Kullanımı:** `src/styles/design-tokens.css:108-114` yapısal katmanları (`.pp-layer-env` → `.pp-layer-critical`) CSS değişkenleriyle yönetir; ancak Şartname §G'deki 10 katmanlı (`Z0`–`Z9`) atamaya göre (`Z4 yüzen paneller`, `Z5 header/dock`, `Z6 dropdown/popover`, `Z7 tooltip`, `Z8 modal/drawer/scrim`, `Z9 toast`) yeniden hizalanmalıdır.

## 3. Mimari ve Mevcut Kabuk Yapısı
- **Standalone & Signals:** Tüm yeni bileşenler Angular 21 standalone + Signals (`signal`, `computed`, `input`, `output`).
- **Mevcut Kabuk (`src/app/features/shell/`):**
  - Klasik kabuk (`app-header`, `app-sidebar`, `mobile-dock`) varsayılan rotadadır; yeni çok pencereli kabuk (`WorkspaceShellComponent`, `WorkspacePlatformService`, `CommandPaletteComponent`, `AppearanceStudioComponent`) `?shell=workspace` bayrağı arkasında canlıdır.
  - `src/app/features/shell/{design-system,logic,ui,rendering,ai-experience,quality,delivery}/` altında tip güvenli temel motor sözleşmeleri hazırdır; gerçek `liquid-gl` çalışma zamanı bağlaması henüz yapılmamıştır (Faz 4).

## 4. Teknik Borç Bulguları
- **`!important` kullanımı:** `src/` genelinde **`9`** adet (çoğu `@media print` / `src/styles.css:109`).
- **Sabit kodlanmış renkler:** `src/styles.css:9-36` (`#0f172a`, `#f8fafc`, `#f4f7fa`, `#060c14`) ve eski özellik bileşenlerinde Tailwind sabit renk sınıfları (`bg-slate-*`, `bg-white`, `text-slate-*`) yaygın.
- **İkon tutarsızlığı:** `src/styles.css:91-105` içinde `mat-icon` (`Material Icons`) kullanılırken yeni `typography-icons.utils.ts` içinde `ICON_REGISTRY` bulunuyor — Faz 2'de tek ikon ailesine birleştirilmeli.
- **Doğrudan DOM manipülasyonu:** `src/app/` içinde 4 dışa aktarma/panoya kopyalama yardımcısında geçici `document.body.appendChild/removeChild` var (`purchasing-export.utils.ts:20-22`, `templates.service.ts:188-191`, `stock-wizard-ops.utils.ts:132-134`, `bulk-import.service.ts:57-59`); görsel bileşenlerde dağınık DOM manipülasyonu bulunmadı.
