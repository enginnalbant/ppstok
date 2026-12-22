# ADR-006: Angular-Native Glass Layer (Zero React Runtime)

- **Status:** Accepted
- **Date:** 2026-12-22
- **Scope:** `src/app/features/shell/`, `docs/frontend-design/`, root `package.json`.
- **Governs:** `00-program-charter.md`, `02-license-and-attribution-policy.md`.

## Context
PPSTOK's frontend workspace rebuild draws its optical glass aesthetic, material tiers, and component interaction semantics from `references/frontend-design/glasscn-components` (pinned commit `15aa50012e6b7e3c84861e66c41f2b911237c685`), which is authored in React/Next.js/shadcn. Importing React, ReactDOM, Next.js, or Radix/shadcn wrappers into PPSTOK's Angular 21 application would introduce a dual-framework client runtime, inflate bundle budgets, break Angular signals/DI ergonomics, and complicate accessibility testing.

## Decision
1. **Angular 21 Native Primitives Only:** All glass surfaces, floating bars, panels, dialogs, buttons, and overlays MUST be implemented as standalone Angular 21 components, directives, and CSS custom property tokens inside PPSTOK (`src/app/features/shell/` and dedicated design-system modules).
2. **Contract Translation, Not Code Vendoring:** `glasscn-components` is treated strictly as a design-contract and variant reference (surface tiers, hairline borders, specular highlights, blur budgets, hover/focus transitions). Its TSX source is never imported into `src/` or bundled into `dist/`.
3. **CI Runtime Guard:** `scripts/verify-frontend-licenses.mjs` and `scripts/verify-repo-hygiene.mjs` enforce that `react`, `react-dom`, and `next` never appear in root `package.json` dependencies or devDependencies.
4. **Accessibility Floor:** No glass blur, opacity, or specular highlight may reduce text or numerical legibility (stock quantities, prices, SKU codes, financial balances) below WCAG AA contrast or override `prefers-reduced-transparency`.

## Consequences
- Single Angular 21 + TypeScript 5.9 runtime with deterministic signals state and existing `check:arch` modular limits (`<= 150` effective lines for UI/utils).
- Clean separation between upstream MIT reference inspiration (`references/frontend-design/glasscn-components`) and PPSTOK-owned production components.
