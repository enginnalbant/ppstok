# Rendering, AI Experience, and Quality Release Gates

> **Scope:** `06-rendering/` (5 specs), `07-ai-experience/` (3 specs), `08-quality/` (5 specs)  
> **Applies to:** PPSTOK Angular 21 Workspace Shell (`?shell=workspace`)  
> **Architectural Constraint:** Component-Only Liquid Glass — structural layers `Z0`–`Z9` never apply `backdrop-filter` or `pp-glass-*`.

## 1. Rendering & Capability Architecture (`06-rendering/`)
- **LiquidGL Adapter (`src/app/features/shell/rendering/liquid-lens-manager.utils.ts`):**
  - Enforces `LIQUID_SURFACE_ALLOWLIST` (mounted floating UI components only; rejects structural layers and dense data grids).
  - Caps concurrent GPU lenses (default `3`), disables chromatic aberration by default, keeps lens canvas pointer-transparent, and gracefully falls back to CSS glass on `webglcontextlost`.
- **Motion Engine Strategy (`src/app/features/shell/rendering/motion-policy.utils.ts`):**
  - Smallest-engine selection (`css` default, `motion` for spatial/spring layout, `anime` for long-form orchestration, `none` for direct pointer-following window drag).
  - `MotionOwnerRegistry` guarantees one active animation owner per `elementKey::property` and cancels stale timelines.
- **3D / GPU Scene Host (`src/app/features/shell/rendering/scene-host-registry.utils.ts`):**
  - Lazy-loaded `SceneRegistry` requiring `accessibleTextSummary` and `has2DFallback` for visualization windows.
  - `SceneHostController` caps DPR (`maxPixelRatio: 1.5`), pauses on hidden tabs, falls back to CSS on device loss, and disposes deterministically.
- **Capability Tiers & Budgets (`src/app/features/shell/rendering/render-capability-budget.utils.ts`):**
  - Deterministic tier resolver (`full` / `enhanced` / `standard` / `safe` / `offline-limited`) with automatic tier demotion when main-thread long tasks exceed `100 ms`.
  - Budgets: `< 250 KB` initial route JS, `CLS < 0.1`, `LCP < 2500 ms`, p95 interaction `< 100 ms`.
- **Liquid Glass Accessibility (`src/app/features/shell/rendering/liquid-a11y-policy.utils.ts`):**
  - OS preferences (`prefers-reduced-transparency`, `prefers-reduced-motion`, `prefers-contrast: more`, `forced-colors`) strictly override decorative user settings.

## 2. AI Experience & Business Action Boundaries (`07-ai-experience/`)
- **Workspace Orchestrator (`src/app/features/shell/ai-experience/ai-workspace-orchestrator.utils.ts`):**
  - Typed `WorkspaceIntentProposal` (`openApp`, `focusWindow`, `splitWindows`, `applyViewPreset`, `setDensity`, `openCommand`, `createDraft`).
  - Validates app registry IDs, active business scope, live RBAC (`evaluateAccess()`), state version freshness, expiry, prompt-injection patterns, offline blocking of server drafts, and produces reversible `WorkspaceUndoRecord`.
- **Adaptive Personalization (`src/app/features/shell/ai-experience/adaptive-personalization.utils.ts`):**
  - Stores only minimized UI signals; rejects forbidden keys (`stockData`, `customerData`, `financialData`, `credentials`, `token`, `rawSearchText`, etc.).
  - Generates opt-in recommendations with `signalSummary`, `confidenceBand`, and `expiresAtMs`; supports pause, dismiss, and history reset per user profile.
- **AI Action Safety (`src/app/features/shell/ai-experience/ai-action-safety.utils.ts`):**
  - 10-state action lifecycle (`suggested` -> `draft` -> `pending-user-confirmation` -> `pending-approval` -> `authorized` -> `executing` -> `executed` | `denied` | `failed` | `unknown-needs-reconciliation`).
  - Parameter snapshot hashing (`computeApprovalSnapshotHash`) invalidates prior approval if any approved parameter changes; blocks unverified `executed` synthesis and blind retry from `unknown-needs-reconciliation`.

## 3. Quality, Responsive, Security & Scorecard (`08-quality/`)
- **Accessibility (`src/app/features/shell/quality/accessibility-interaction.utils.ts`):**
  - Documents keyboard alternatives for all 6 pointer workspace operations, `44px` coarse touch target check, and milestone-throttled live-region announcements (suppresses per-token AI stream spam).
- **Responsive Adaptation (`src/app/features/shell/quality/responsive-adaptation.utils.ts`):**
  - 7 canonical viewports (`320x640`, `390x844`, `768x1024`, `1024x768`, `1280x720`, `1440x900`, `1920x1080`), viewport/container/input classifiers without User-Agent sniffing, and min-size overflow conversion to `single-app-sheet`.
- **Security & Privacy (`src/app/features/shell/quality/security-privacy-boundary.utils.ts`):**
  - External URL scheme/host allowlist (`noopener noreferrer`), workspace storage key sanitization, account/scope switch cleanup planner, non-enumerating denial messages, and telemetry redaction.
- **Design Quality Scorecard (`src/app/features/shell/quality/design-quality-scorecard.utils.ts`):**
  - 10 weighted dimensions + 5 release-blocking critical gates with time-bounded waiver governance.

## 4. Verification Status
- **Locally Tested:** Unit tests in `rendering-engines.spec.ts`, `ai-experience-and-safety.spec.ts`, and `quality-security-scorecard.spec.ts` + full governance, architecture, index, and production build gates.
- **Visually Inspected:** Live browser verification of `?shell=workspace` across `1920x1080`, `1440x900`, `1280x720`, `1024x768`, `768x1024`, `390x844`, and `320x640`.
- **Externally Unverified (Deferred to Staging / Physical Device QA):** Physical mobile camera/OCR touch tests, NVDA/VoiceOver/TalkBack screen-reader sessions, real GPU 60/120 Hz WebGPU traces, and 30-minute soak memory profiling.
