# 1.2 Glasscn Derin Analizi (`references/frontend-design/glasscn-components`)

> **Sabitlenen Commit:** `15aa50012e6b7e3c84861e66c41f2b911237c685` (`master`, 2026-09-18)  
> **Teknoloji Yığını (`package.json:17-53`):** Next.js `16.3.5`, React `19.3.0`, `@base-ui/react ^1.4.1`, Tailwind CSS `^4.2.1`, `class-variance-authority ^0.7.1`, `clsx ^2.1.1`, `tailwind-merge ^3.5.0`, `motion ^12.38.0`, `cmdk ^1.1.1`, `lucide-react ^1.11.0`, `next-themes ^0.4.6`, `@paper-design/shaders-react ^0.0.76`.

## 1. Dizin Ağacı ve Klasör Rolleri
- `app/` — Next.js App Router dokümantasyon/vitrin sayfaları ve global tema/stil girişi (`app/globals.css:1-256`).
- `components/ui/` — **33** temel Base UI / shadcn primitif bileşeni (`button.tsx`, `card.tsx`, `dialog.tsx`, `command.tsx`, `popover.tsx`, `select.tsx`, `sidebar.tsx`, `tabs.tsx`, `tooltip.tsx`, vb.).
- `components/ui/glasscn/` — **33** cam sarmalayıcı ve sıvı cam bileşeni (`glass-alert.tsx` → `preference.tsx`, `liquid-glass.tsx`, `liquid-badge.tsx`, `liquid-switch.tsx`, `liquid-text.tsx`, `liquid-watch.tsx`).
- `components/theme-provider.tsx` & `components/home/` — `next-themes` tabanlı tema sağlayıcı ve vitrin kartları.
- `lib/` — Paylaşılan yardımcılar: `glass-variants.ts` (satır 1–58), `utils.ts` (`cn`, satır 1–7), `component-docs.tsx`, `highlight-code.ts`, `metadata.ts`.
- `public/r/` & `registry.json` — shadcn CLI dağıtım kayıt defteri JSON dosyaları.
- `hooks/` & `learning/` — React özel kancaları ve öğrenme/deney klasörü.

## 2. Paylaşılan Primitifler ve Stil Mimarisi
- **Sınıf Birleştirme (`lib/utils.ts:4-6`):** `cn(...inputs)` (`clsx` + `tailwind-merge`).
- **Cam Varyant Motoru (`lib/glass-variants.ts:1-58`):**
  - 5 varyant: `clear`, `frosted`, `subtle`, `liquid`, `liquid-refract`.
  - `clear` (`satır 7-12`): `backdrop-blur-[2px] backdrop-saturate-[1.9]`, `bg-white/[0.25]`, `border-white/[0.5]`.
  - `frosted` (`satır 13-18`): `backdrop-blur-[16px] backdrop-saturate-[1.6]`, `bg-white/[0.55]`, `border-white/[0.4]`.
  - `subtle` (`satır 19-24`): `backdrop-blur-[4px] backdrop-saturate-[1.5]`, `bg-white/[0.3]`, `border-black/[0.05]`.
  - `liquid` (`satır 25-55`): `backdrop-blur-[12px] backdrop-saturate-[1.8] backdrop-brightness-[1.05]`, çok katmanlı radial-gradient parlama, 6 katmanlı iç/dış bevel `box-shadow`, `animate-[liquid-drift_18s_ease-in-out_infinite] motion-reduce:animate-none`.
  - `liquid-refract` (`satır 4, 56`): `bg-transparent border-0 shadow-none` — kırılma yüzeyini `LiquidGlass` SVG filtresine devreder.
- **SVG Deplasman Kırılması (`components/ui/glasscn/liquid-glass.tsx:17-200`):**
  - `createDisplacementMap()` (`satır 47-120`): Yuvarlatılmış dikdörtgen SDF + `convexSquircle` (`satır 122-124`) ile ≤ `480px` Canvas PNG deplasman haritası üretir ve önbelleğe alır (`displacementMapCache`).
  - **Kritik Tarayıcı Kısıtı (`satır 29-38`):** `backdrop-filter: url(#filter)` yalnızca Chromium (`Chrome/Edge`) tarayıcılarında çalışır; Safari ve Firefox SVG backdrop filtresini işlemediği için UA kontrolüyle devre dışı bırakılır.
- **Tema ve Tokenlar (`app/globals.css:55-131`):** OKLCH tabanlı `:root` (açık) ve `.dark` (koyu) CSS değişkenleri (`--background`, `--foreground`, `--card`, `--popover`, `--border`, `--ring`, `--radius: 0.625rem`); `@keyframes liquid-drift` (`satır 181-200`).

## 3. Glasscn Bileşen Envanteri (33 Cam Bileşeni)
| Grup | Bileşenler (`components/ui/glasscn/*.tsx`) | Varyant / Durum / A11y | Temel Bağımlılık |
|---|---|---|---|
| **Surface / Layout** | `glass-card`, `glass-scrim-card`, `glass-item`, `glass-separator`, `glass-sidebar`, `glass-skeleton`, `liquid-glass`, `liquid-watch` | `glassVariant` (`FrostGlassVariant`), `ResizeObserver` (`liquid-glass.tsx:197`) | `glass-variants.ts`, `cn()` |
| **Interactive / Controls** | `glass-button`, `glass-button-group`, `glass-badge`, `liquid-badge`, `glass-toggle-group`, `glass-contact-pill`, `glass-icon`, `glass-theme-switcher`, `preference` | `cva` varyantları, hover/focus-visible/disabled, `next-themes` | `class-variance-authority`, `@base-ui/react`, `lucide-react` |
| **Forms** | `glass-input`, `glass-checkbox`, `glass-radio-group`, `glass-select`, `glass-combobox`, `glass-calendar`, `liquid-switch` | Kontrollü/kontrolsüz React state, Base UI klavye/ARIA | `@base-ui/react`, `react-day-picker`, `motion` |
| **Overlays & Feedback** | `glass-alert`, `glass-alert-dialog`, `glass-dropdown-menu`, `glass-popover`, `glass-command`, `glass-progress` | Portal/focus-trap/Escape (Base UI & `cmdk`) | `@base-ui/react`, `cmdk` |
| **Typography / Docs** | `highlight-phrase`, `liquid-text`, `glass-code-block-command` | Vitrin / kod bloğu yardımcıları | `shiki`, `motion` |

## 4. Taşınabilirlik Sınıflandırma Tablosu
| Kategori | Kapsam | Kanıt | PPSTOK / Angular Kararı |
|---|---|---|---|
| **(a) Doğrudan Taşınabilir Kavram & Değerler** | 5 cam varyantı CSS reçetesi (`clear/frosted/subtle/liquid/liquid-refract`), çok katmanlı bevel `box-shadow` matematiği, `convexSquircle` SDF deplasman formülü, OKLCH token yapısı, `motion-reduce` kuralı | `lib/glass-variants.ts:6-57`, `liquid-glass.tsx:47-124`, `globals.css:55-131` | PPSTOK'un 9 malzeme profiline (`glass-subtle` .. `glass-control`) ve açık `#F7F8FA` Z0 zeminine kalibre edilerek CSS tokenlarına uyarlanır. |
| **(b) Angular'a Yeniden Yazılacak Kısımlar** | React `forwardRef`, `useEffect`/`ResizeObserver`, `useId`, Base UI portal/dialog/popover/menu/select/combobox, `cmdk`, `next-themes`, `cva` API'si | `components/ui/glasscn/*.tsx`, `package.json:18-36` | Angular 21 standalone bileşenleri, Signals (`input`/`computed`), `DestroyRef`, `@angular/cdk/overlay` ve `GlassThemeEngine` ile yerel yazılır. |
| **(c) Taşınmayacak Kısımlar ve Nedeni** | `react`, `react-dom`, `next`, `next-themes`, `@base-ui/react`, `cmdk`, `shiki`, `@paper-design/shaders-react`, `@vercel/analytics`, `glass-code-block-command`, `liquid-watch`, `public/r/` | `package.json:18-36`, `app/` | Değişmez Kısıt #1: React ikinci runtime olarak eklenmez; dokümantasyon/vitrin parçaları PPSTOK ERP ürününe ait değildir. |
