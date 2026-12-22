# Frontend Rebuild Delivery Roadmap, Module Map, Rollout Safety & Risk Register

> **Scope:** `09-delivery/` (5 specs) & `10-references/` (4 specs)  
> **Applies to:** PPSTOK Angular 21 frontend (`?shell=workspace` with `?shell=legacy` escape route)

## 1. Eight-Wave Delivery Roadmap (`W0`–`W7`)
| Wave | Scope | Status | Rollback Checkpoint |
|---|---|---|---|
| **W0** | Reference submodules (`6/6` pinned), manifest, graph, notices, CI governance gate | Complete & Verified | Revert governance docs/submodules |
| **W1** | 3-tier OKLCH/sRGB/P3 design tokens, typography, `ICON_REGISTRY`, glass primitives | Complete & Verified | Zero production route change |
| **W2** | Z0–Z9 zero-glass structural layers, Header, Dock, Command Palette, Appearance Studio | Complete & Verified | `?shell=legacy` feature flag |
| **W3** | 23-app catalog, window manager state machine, drag/resize/keyboard shortcuts | Complete & Verified | Full-page fallback route |
| **W4** | Split 50/50 layouts, snap, multi-desktop, versioned presentation persistence | Complete & Verified | Presentation-only reset |
| **W5** | Incremental feature migration inside workspace hosts (Inventory → AI) | Foundation Ready (Live Shell Mounts Active Tab) | Per-feature legacy route |
| **W6** | `LiquidLensManager`, `MotionPolicy`, `SceneHostController`, capability budgets & a11y | Complete & Verified | Disable `liquid-effects` / `three-background` |
| **W7** | AI orchestration, adaptive personalization, 10-state action safety, quality scorecard | Complete & Verified | Disable `ai-workspace-suggestions` |

## 2. Reconciled Canonical Module Map (`src/app/features/shell/`)
- `design-system/` — `design-tokens.utils.ts`, `typography-icons.utils.ts`, `liquid-lens-adapter.utils.ts` (plus `src/styles/{design-tokens,glass-materials}.css`)
- `logic/` — window state machine, geometry, split layout, persistence, Z-layers, Z0 wallpaper engine, command registry, appearance studio, governance guards
- `ui/` — `GlassButtonComponent`, `GlassBadgeComponent`, operational data grid, wizard feedback, AI suggestion card contracts
- `components/` — `WorkspaceShellComponent`, `CommandPaletteComponent`, `AppearanceStudioComponent`, `GlassSurfaceComponent`, `WorkspaceOverlayComponent`, plus legacy shell components
- `services/` — `WorkspacePlatformService` (Signals-based shell state coordinator)
- `rendering/` — `LiquidLensManager`, `MotionPolicy`, `SceneHostController`, capability tier budgets, liquid glass a11y policy
- `ai-experience/` — `validateWorkspaceIntent`, `AdaptivePersonalization`, `AiActionSafety` 10-state machine
- `quality/` — WCAG 2.2 AA interaction contracts, 7-viewport responsive adaptation, security/privacy boundary, 10-dimension release scorecard
- `delivery/` — rollout feature flags & rollback safety, 8-wave dependency & P0/P1 risk register, narrow reference graph query engine

## 3. Feature Flags & Rollout Safety (`rollout-rollback-safety.utils.ts`)
- Flags: `shell-v2`, `window-manager`, `liquid-effects`, `three-background`, `ai-workspace-suggestions` (all default `false` until cohort promotion: `internal-test` → `selected-operators` → `wider-users` → `default-shell`).
- Deep links and bookmarks remain valid in both `?shell=workspace` and `?shell=legacy`; rollback never mutates or deletes business data.

## 4. Frontend ADRs (`ADR-UI-001`..`ADR-UI-007` Reconciled with `docs/adr/ADR-006..ADR-009`)
- **ADR-UI-001 / ADR-006:** Angular 21 Signals is the sole UI runtime; zero React/Next/shadcn runtime.
- **ADR-UI-002 / ADR-006:** `glasscn-components` is visual contract reference only; **Component-Only Liquid Glass** (never on structural `Z0`–`Z9` layers).
- **ADR-UI-003 / ADR-008:** `liquidGL` is optional, centralized in `LiquidLensManager`, capped at 3 GPU lenses, CSS fallback permanent.
- **ADR-UI-004 / ADR-008:** `Z0` environment layer is strictly isolated (`pointer-events: none`) from interactive workspace content.
- **ADR-UI-005 / ADR-007:** Shell services own window/workspace state; feature components stay content providers.
- **ADR-UI-006 / ADR-008:** CSS is default motion/material path; Motion/anime.js/Three.js are scoped and lazy-loaded.
- **ADR-UI-007:** Single-family `ICON_REGISTRY` active today; `@lucide/angular` adoption remains optional pending bundle/license review.

## 5. P0/P1 Risk Register (`delivery-roadmap-risk.utils.ts`)
All 5 P0/P1 risks (`RSK-FE-01`..`RSK-FE-05`) have named owners, automated detection tests, tested fallbacks, and explicit rollback flags verified by `delivery-and-reference-graph.spec.ts`.
