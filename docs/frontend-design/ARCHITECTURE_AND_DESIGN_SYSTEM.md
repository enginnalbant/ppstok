# Architecture & Design System Implementation Summary (`02-architecture` & `03-design-system`)

> **Applies to:** PPSTOK Angular 21 Frontend  
> **Key Policy:** **Structural Z0–Z9 layers NEVER apply Liquid Glass.** Only UI components mounted on top of those layers (Header, Dock, Window Titlebar, Cards, Badges, Popovers, Context Menu, Dialogs) use Liquid Glass materials (`glasscn` + optional `liquidGL` fallback chain).

## 1. `02-architecture` Modules (`src/app/features/shell/`)
- **Z0–Z9 Layer Composition (`logic/z-layer-composition.utils.ts`):** `Z_LAYER_COMPOSITION_MAP` (`--layer-env` .. `--layer-os`), pointer/focus/print policies, `assertNoLiquidGlassOnLayer()`, `validateLayerStackOrder()`.
- **Split Tree & Persistence (`logic/workspace-persistence.utils.ts`):** Serializable `SplitNode`/`WindowLeaf` tree, `v1 -> v3` schema migration (`migrateWorkspaceSnapshot`), corrupt-record diagnostic copy fallback, PII/business key sanitization (`sanitizeExportedLayout`), and concurrent-tab `updatedAt` conflict resolution.
- **Routing, Overlay & Focus Coordination (`logic/routing-overlay-focus.utils.ts`):** `pushOverlay`/`dismissOverlayByTrigger` (`Z3`/`Z5`/`Z6`/`Z7`), `resolveActiveFocusScope`, IME & focused-input shortcut suppression (`shouldSuppressGlobalShortcut`), shortcut conflict detection, and edge-clamped context menu placement.
- **Runtime Platform Facade (`services/workspace-platform.service.ts`) & Live Workspace Shell (`components/workspace-shell.component.{ts,html}`):** Feature-flagged via `?shell=workspace` while preserving legacy shell as the default escape route (`?shell=legacy`).

## 2. `03-design-system` Modules (`src/styles/design-tokens.css` & `src/app/features/shell/design-system/`)
- **3-Tier CSS Tokens (`src/styles/design-tokens.css`):** OKLCH/sRGB neutrals (`dark-graphite` default, `light` first-class), 9 accent ramps, 4px spacing scale, Display-P3 `@supports` ambient enhancement, zero-glass `.pp-layer-*` structural rules, and component-only `.pp-glass-{clear,frosted,subtle,liquid,liquid-refract,solid}` classes with `prefers-reduced-transparency` and `[data-pp-contrast="high"]` opaque fallbacks.
- **Contrast & Theme Validation (`design-system/design-tokens.utils.ts`):** Automated WCAG AA (`>= 4.5:1`) luminance contrast checks across dark-graphite and light semantic pairs.
- **Typography & Icon Registry (`design-system/typography-icons.utils.ts`):** 13 named typography roles (`tabular-nums` for `numeric`/`kpi`/`identifier`/`code`, Turkish `İ/ı` casing) and single-family `ICON_REGISTRY` (18 semantic domain icons).
- **LiquidLensAdapter (`design-system/liquid-lens-adapter.utils.ts`):** Enforces `webgpu -> webgl2 -> webgl -> css-backdrop -> solid-opaque` fallback chain, rejects `structural-layer` targets, and provides leak-free `destroy()` teardown.
