# Faz 3 — Angular-Native Glasscn Bileşen Kiti, Self-Host Fontlar ve Açık Beyaz Kabuk

> **Kapsam:** 12 Angular 21 standalone Glasscn bileşeni + Toast servisi, 4 self-host SIL OFL değişken font ailesi, hibrit 1.5px SVG/@lucide/angular ikon sistemi, kapsamlı `?shell=catalog` etkileşimli vitrini, `?shell=workspace` yumuşak beyaz (`#F7F8FA`) varsayılan geçişi ve Faz 4 paket kurulumları (`liquid-gl@3.0.0`, `motion`, `animejs`, `three`).  
> **Kapsam Dışı (Faz 4):** `liquid-gl` WebGPU/WebGL çalışma zamanı bağlaması (ilk yükte `0 kB` — yalnızca lazy-import ile Faz 4'te etkinleştirilecek).

## 1. Angular-Native Glasscn Bileşen Kiti (`src/app/features/shell/glasscn/`)
| Bileşen | Dosya | Profil / Katman | Erişilebilirlik & Özellik |
|---|---|---|---|
| `GlassIconComponent` | `glass-icon.component.ts` | `14/16/20/24px`, `1.5px` | Hibrit SVG/@lucide/angular kayıt defteri (`24` ikon), `currentColor`, sıfır emoji |
| `GlassCardComponent` | `glass-card.component.ts` | `glass-standard`..`prominent` / `Z2` | Başlık/içerik/altbilgi slotları + `businessCritical` opak mod |
| `GlassInputComponent` | `glass-input.component.ts` | `glass-control` / opak form | `aria-invalid`, `aria-describedby`, `role="alert"`, `tabular-nums` |
| `GlassSelectComponent` | `glass-select.component.ts` | `glass-control` + `Z6` `glass-elevated` | `role="combobox"`, `role="listbox"`, `aria-expanded`, `Escape` |
| `GlassSwitchComponent` | `glass-switch.component.ts` | `glass-control` / `Z2` | `role="switch"`, `aria-checked`, klavye Space/Enter |
| `GlassTabsComponent` | `glass-tabs.component.ts` | `glass-subtle` / `Z2` | `role="tablist"` / `role="tab"`, `aria-selected` |
| `GlassDialogComponent` | `glass-dialog.component.ts` | `Z8` `glass-modal` + scrim α0.18 | `role="dialog"`, `aria-modal="true"`, `Escape` + dış tıklama |
| `GlassPopoverComponent` | `glass-popover.component.ts` | `Z6` `glass-elevated` | `aria-expanded`, `Escape` kapatma |
| `GlassToastService` & `Host` | `glass-toast.service.ts` / `host` | `Z9` `glass-floating` | `aria-live="polite"`, otomatik kapanma + manuel kapatma |
| `GlassProgress` & `Skeleton` | `glass-progress-skeleton.component.ts` | `glass-subtle` / `Z2` | `role="progressbar"`, `motion-reduce:animate-none` |
| `GlassAlertComponent` | `glass-alert.component.ts` | `glass-standard` / `Z2` | 4 semantik ton (`info/success/warning/error`), ikon + kenarlık |

## 2. Self-Host Fontlar (Çevrimdışı Hazır, SIL OFL 1.1)
`src/index.html` içindeki harici Google Fonts `Inter`/`JetBrains Mono` bağlantısı kaldırıldı; `src/styles.css` üzerinden 4 değişken font ailesi yerel olarak paketlendi:
- `Inter Variable` (`@fontsource-variable/inter`) — varsayılan arayüz fontu
- `Plus Jakarta Sans Variable` (`@fontsource-variable/plus-jakarta-sans`) — geometrik başlık seçeneği
- `IBM Plex Sans Variable` (`@fontsource-variable/ibm-plex-sans`) — endüstriyel ERP tablo/veri seçeneği
- `JetBrains Mono Variable` (`@fontsource-variable/jetbrains-mono`) — kod & `tabular-nums` stok rakamları

## 3. Faz 4 Paket Hazırlığı (SPDX Doğrulandı, İlk Yükte `0 kB`)
`liquid-gl@3.0.0`, `motion@15.0.3`, `animejs@5.1.0`, `three@0.188.0`, `@types/three@0.188.0`, `@lucide/angular@1.95.0` kuruldu ve `bun run verify:frontend-licenses` ile `37/37` kök bağımlılık **0 ihlal** ile doğrulandı.
