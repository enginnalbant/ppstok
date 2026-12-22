# Components Library & Workspace Shell Subsystems (`04-components` & `05-workspace-shell`)

> **Applies to:** PPSTOK Angular 21 Frontend (`src/app/features/shell/`)  
> **Component-Only Liquid Glass Policy:** Structural Z0–Z9 layers NEVER apply Liquid Glass; ONLY components mounted on top of layers (Header, Dock, Window Titlebar, Command Palette, Appearance Studio, Buttons, Badges, Context Menus) use Liquid Glass with CSS-only & reduced-a11y opaque fallbacks.

## 1. `04-components/` (`src/app/features/shell/ui/`)
- **`GlassButtonComponent` (`ui/glass-button.component.ts`):** 7 variants (`primary`, `secondary`, `tertiary`, `ghost`, `outline`, `destructive`, `icon-only`), loading double-submit lock, `ICON_REGISTRY` resolution, mandatory accessible labels for icon-only controls.
- **`GlassBadgeComponent` (`ui/glass-badge.component.ts`):** Semantic icon + label pairing (never color-only) + `99+` capped numeric formatting (`formatCappedCount`).
- **`operational-data-grid.utils.ts`:** Required identity column protection (`enforceRequiredIdentityColumns`), strict locale number parsing (`parseLocaleNumberStrict`), exact-ID-first search ranking, raw numeric/date sorting, `no-records` vs `no-matches` empty state distinction, and tenant scope bulk-action guard.
- **`wizard-feedback.utils.ts`:** Multi-step wizard state machine with step validation, draft retention on Back, duplicate-submit idempotency guard, and offline `queue-offline` (inventory) vs `blocked` (finance/approval) policy.
- **`ai-suggestion.utils.ts`:** Explainable AI suggestion model, untrusted text HTML escaping, prompt-injection detection, missing-citation / stale-evidence / cross-scope refusal, and explicit user confirmation gate.

## 2. `05-workspace-shell/` (`src/app/features/shell/`)
- **Z0 Wallpaper Engine (`logic/z0-wallpaper-engine.utils.ts`):** Curated wallpaper catalog, luminance-adaptive chrome tone, `webgpu -> webgl2 -> css-gradient -> static-fallback -> solid-neutral` chain, automatic pause on `tabHidden`/`reducedMotion`/`powerSave`, and user media MIME/size validation.
- **Unified Command Registry & Command Palette (`logic/command-registry.utils.ts`, `components/command-palette.component.ts`):** Shared single source for Context Menus and Command Palette (`Ctrl+K`), live RBAC re-check at invocation via `evaluateAccess()`, and explicit confirmation for destructive actions.
- **Appearance Studio (`logic/appearance-studio.utils.ts`, `components/appearance-studio.component.ts`):** Draft/Preview/Apply/Cancel/Reset state machine, OS accessibility override dominance (`reducedMotion`, `reducedTransparency`, `highContrast`), and strict allowlisted import validation blocking arbitrary CSS injection.
