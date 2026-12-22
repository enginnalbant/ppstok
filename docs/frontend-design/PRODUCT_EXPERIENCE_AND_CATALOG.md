# Product Experience, Application Catalog & Workspace Interaction Model (`01-product`)

> **Owner:** Frontend platform / design systems  
> **Applies to:** PPSTOK Angular 21 frontend (`src/app/features/shell/logic/`)  
> **Specifications Implemented:** `01-experience-principles.md`, `02-information-architecture-and-app-catalog.md`, `03-workspace-interaction-model.md`  
> **Referenced Submodules:** `apple-design-skill` (`tokens.md`, `cross-platform.md`), `glasscn-components` (`lib/glass-variants.ts`, `glass-card.tsx`), `liquidGL` (`package/README.md`), `taste-skill`, `superpowers`

## 1. Experience Principles & Visual Direction

- **Content First, Glass as Frame:** Business data surfaces (`content-surface`: tables, forms, ledgers, SKU/currency readouts) always resolve to opaque, high-contrast (`>= 4.5:1`) surfaces with `allowGpuLens: false`. Glass (`chrome-glass`, `overlay-glass`) frames the floating workspace chrome only.
- **Default & First-Class Themes:** Default theme is **Dark Graphite** (`dark-graphite`) with subtle cobalt/teal accents (`cobalt-teal`); **Light** (`light`) is a first-class theme.
- **Reversible Customization:** Implemented in `src/app/features/shell/logic/workspace-experience.utils.ts` (`previewExperiencePatch`, `commitExperiencePatch`, `undoExperienceChange`, `resetExperienceProfile`).
- **Accessible Density Floors:** `validateDensityFloor()` enforces `minFontSizePx >= 12`, `minTargetPx >= 28` (desktop) / `>= 44` (touch), and `maxChromeHeightPx <= 44`.
- **Offline Data Clarity:** `OFFLINE_DATA_CLASSIFICATIONS` explicitly distinguishes `cached-read`, `local-preference`, `queued-operation`, and `server-authoritative`.

## 2. Application Catalog (23 Applications)

Implemented in `src/app/features/shell/logic/workspace-app-catalog.utils.ts` (`WORKSPACE_APP_CATALOG`):
- Preserves all **21 existing `AppTab` routes** (`dashboard`, `stoklar`, `stok_sihirbazi`, `mal_kabul`, `ai_asistan`, `siparisler`, `completed_orders`, `planlama`, `talep_listesi`, `cariler`, `cari_hareketleri`, `cari_bakiye`, `cari_analiz`, `mutabakat`, `fason`, `stok_raporlari`, `stok_analiz`, `araclar`, `islerim`, `ai_kategorizasyon`, `aisrp_scanner`).
- Adds **2 workspace platform apps**: **Aktivite Merkezi** (`ppstok.activity-center`, `/app/activity-center`) and **Görünüm Stüdyosu** (`ppstok.appearance-studio`, `/app/appearance-studio`).
- Every app declares stable `id`, `route`, `icon`, `primaryTask`, lazy `loader`, `minSize`/`defaultSize`, `preferredPresentation` & `allowedPresentations`, `instancePolicy` (`singleton-focus` vs `multi-instance`), `memoryPolicy`, and server-aligned RBAC `permission` checked via `evaluateAccess()`.
- Viewport adaptation (`resolveAppPresentation`): Desktop (`>= 1024px`) uses `window`/`panel`; mobile (`< 768px`) automatically adapts to `full-page` or `sheet` instead of shrinking desktop windows.

## 3. Workspace Interaction State Machine

Implemented in `workspace-interaction.types.ts`, `workspace-geometry.utils.ts`, `workspace-state-machine.utils.ts`, `workspace-layout.utils.ts`, and `workspace-context-menu.utils.ts`:
- **Window Lifecycle:** `opening`, `normal`, `focused`, `maximized`, `minimized`, `snapping`, `closing`, `closed`, `error`.
- **Workspace Lifecycle:** `active`, `inactive`, `creating`, `deleting`, `restoring` with per-desktop `focusHistory` and explicit `splitLayout`.
- **Centralized Stacking:** Window z-index is centrally allocated in `[100, 590]` (below overlay layers `Z6`–`Z8` in `600..800`).
- **Safety Guarantees:**
  - Dragging is permitted only from `window-titlebar` or `window-drag-handle` (`isDragHandleAllowed`).
  - `cancelWindowInteraction` guarantees pointer/touch/tab-loss cancellation never strands a window in `snapping`.
  - `requestCloseWindow` blocks silent data loss when `dirtyForm` or `busyReason` is active and provides an explicit reason + next step.
  - `computeSplitPaneBounds` collapses cleanly to single-pane mode when viewport width/height cannot satisfy `minPanePx * 2`.
  - `reclampAllWindowsForViewport` keeps every window reachable across `1280x720`, `1440x900`, `1920x1080`, `1024x768`, `768x1024`, and `390x844`.
