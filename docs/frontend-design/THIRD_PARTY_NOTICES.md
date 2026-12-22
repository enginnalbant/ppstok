# Third-Party Notices & Asset License Inventory

> **Applies to:** PPSTOK Angular 21 Frontend Workspace Rebuild  
> **Policy Authority:** `02-license-and-attribution-policy.md`, `ADR-006`, `ADR-008`  
> **Automated Gate:** `node scripts/verify-frontend-licenses.mjs` (`bun run verify:frontend-governance`)

## 1. Non-Endorsement & Trademark Notice

References to Apple Human Interface Guidelines, macOS, iPadOS, iOS, or Liquid Glass terminology throughout PPSTOK design specifications describe independent web/Angular design guidance only. PPSTOK is **not** officially affiliated with, certified by, or endorsed by Apple Inc.

## 2. Pinned Design Reference Submodules (`references/frontend-design/`)

Every upstream repository was audited at its commit-pinned `LICENSE` and `NOTICE` files on `2026-12-22`. Root MIT licenses do **not** grant blanket rights over excluded or third-party subdirectories listed below.

| Repository | Pinned Commit SHA | Verified Root License & Copyright | Evidence Path | Excluded Paths (Do NOT Copy/Bundle) |
|---|---|---|---|---|
| `obra/superpowers` | `522986dabe61efd8bee711a6ffe30df679cf6195` | MIT License — Copyright (c) 2025 Jesse Vincent | `references/frontend-design/superpowers/LICENSE` | None declared; inspect individual files before copying |
| `dickwu/apple-design-skill` | `eb3fb3a0dccdd957c53a48a28c258cd9163d942b` | MIT License (skill code & original fork text only) — Copyright (c) 2026 Peilin Wu | `references/frontend-design/apple-design-skill/LICENSE`, `NOTICE.md` | `references/hig/` (reproduced Apple HIG text from `developer.apple.com`, NOT MIT-licensed), `references/hig-lookup.md` |
| `Leonxlnx/taste-skill` | `bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb` | MIT License — Copyright (c) 2026 Leonxlnx | `references/frontend-design/taste-skill/LICENSE` | `assets/` (sponsor logos/media), `examples/` (demo showcase assets) |
| `nextlevelbuilder/ui-ux-pro-max-skill` | `08bf7cb659675b8a5a7957904bc36315f0f798fe` | MIT License — Copyright (c) 2024 Next Level Builder | `references/frontend-design/ui-ux-pro-max-skill/LICENSE` | `cli/assets/fonts/` (verify individual font licenses before any copy) |
| `naughtyduk/liquidGL` | `88f681ab7035fd55b04f63edff1841e32c4199e9` | MIT License (`scripts/` and `package/` ONLY) — Copyright (c) NaughtyDuk | `references/frontend-design/liquidGL/LICENSE`, `package/LICENSE` | `assets/` (`assets/audio/`, `assets/fonts/`, `assets/images/`, `assets/videos/`) — explicitly excluded by `LICENSE` ("Exclusion of Assets") |
| `kostyniuk/glasscn-components` | `15aa50012e6b7e3c84861e66c41f2b911237c685` | MIT License — Copyright (c) 2026 Alex Kostyniuk | `references/frontend-design/glasscn-components/LICENSE` | `app/`, `public/` (Next.js docs site; do not import React/Next/shadcn runtime into PPSTOK) |

### Required Attribution Rules When Adapting Code
- Preserve upstream copyright & MIT permission notices in copied files or consolidate attribution in this document when adapting substantial MIT-covered algorithms (such as selective `liquidGL` shader/adapter logic from `package/`).
- Never copy reproduced Apple HIG markdown pages from `references/frontend-design/apple-design-skill/references/hig/` into `docs/` or `src/`. Paraphrase rules in original prose and cite official `https://developer.apple.com/design/human-interface-guidelines/` URLs.
- Never copy any file from `references/frontend-design/liquidGL/assets/` (including `.mp3`, `.mp4`, `.woff2` fonts such as `NeueHaasDisplay*` or `PPSupplyMono-Regular.woff2`) into `src/` or `public/`.

## 3. Fonts & Icons Attribution (`src/assets/fonts/font-manifest.json`)

| Asset Family | Role | License | Turkish (`tr-TR`) Latin-Ext Support | Current Delivery |
|---|---|---|---|---|
| **Inter** (400–800) | Primary UI sans-serif | SIL Open Font License 1.1 (`OFL-1.1`) | Yes (`Ç ç Ğ ğ İ ı Ö ö Ş ş Ü ü`) | Google Fonts CSS2 (`src/index.html`); planned local OFL `.woff2` bundle |
| **JetBrains Mono** (400–700) | Tabular numeric / SKU / code monospace | SIL Open Font License 1.1 (`OFL-1.1`) | Yes (`Ç ç Ğ ğ İ ı Ö ö Ş ş Ü ü`) | Google Fonts CSS2 (`src/index.html`); planned local OFL `.woff2` bundle |
| **Material Icons** (400) | Single core UI icon family | Apache License 2.0 (`Apache-2.0`) | N/A (icon glyphs) | Google Fonts Icon CSS (`src/index.html`); no mixed emoji in core chrome |

## 4. Root Frontend Dependency License Inventory (Verified `2026-12-22`)

Audited from `package.json` + installed `node_modules/*/package.json` prior to adding any frontend rebuild packages (zero React/Next runtime packages present):

| License | Packages |
|---|---|
| **MIT** | `@angular/build`, `@angular/cdk`, `@angular/cli`, `@angular/common`, `@angular/compiler`, `@angular/compiler-cli`, `@angular/core`, `@angular/forms`, `@angular/material`, `@angular/platform-browser`, `@tailwindcss/postcss`, `@types/d3`, `@zxing/browser`, `chart.js`, `eslint`, `jspdf`, `jspdf-autotable`, `postcss` |
| **Apache-2.0** | `@firebase/eslint-plugin-security-rules`, `@zxing/library`, `firebase`, `rxjs`, `tesseract.js`, `typescript`, `xlsx` |
| **ISC** | `d3` |
| **0BSD** | `tslib` |

Any newly proposed frontend package MUST pass license review (`MIT`, `Apache-2.0`, `BSD-*`, `ISC`, `0BSD`, `OFL-1.1`), Angular 21 compatibility check, bundle budget evaluation, and fallback check before installation.
