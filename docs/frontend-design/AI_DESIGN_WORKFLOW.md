# AI Agent Design & Implementation Workflow (PPSTOK Frontend)

> **Owner:** Frontend platform / design systems  
> **Applies to:** All AI coding agents working on PPSTOK Angular 21 frontend changes  
> **Prerequisites:** Read root [`AGENTS.md`](../../AGENTS.md), [`AI_WORKFLOW.md`](../../AI_WORKFLOW.md), [`AI_CHANGE_PROTOCOL.md`](../../AI_CHANGE_PROTOCOL.md), [`AI_INDEX_POLICY.md`](../../AI_INDEX_POLICY.md), and [`REFERENCE_CATALOG.md`](./REFERENCE_CATALOG.md).

## 1. Mandatory Task Classification

Before editing any frontend file, classify the work unit into exactly one primary category:

| Task Kind | Scope | Primary Reference Subset (Minimal Context) |
|---|---|---|
| `new-shell-capability` | Workspace layout, window manager, header/dock, overlay stack, route-to-window adapter | `superpowers`, `apple-design-skill` (MIT docs), `ui-ux-pro-max-skill` (`angular.csv`), `glasscn-components` |
| `new-component` | Standalone Angular glass primitive, dialog, sheet, command bar, control | `superpowers`, `glasscn-components` (target component only), `apple-design-skill` (`tokens.md`, `web-build.md`), `taste-skill` (`craft.md`) |
| `existing-feature-migration` | Moving an existing `AppTab` domain view into the workspace shell without changing domain commands | `superpowers`, `ui-ux-pro-max-skill` (`angular.csv`), `taste-skill` (`compose.md`, `cards.md`) |
| `visual-polish` | Typography, spacing, contrast, motion restraint, hover/focus polish, responsive layout | `taste-skill` (`craft.md`, `gate.md`), `apple-design-skill` (`tokens.md`, `scripts/contrast.mjs`) |
| `defect-correction` | Fixing broken interactions, layout overflow, a11y contrast, fallback or GPU errors | `superpowers` (`systematic-debugging`, `test-driven-development`), `apple-design-skill` (`code-audit.md`) |

**Minimal-context rule:** Never dump entire reference repositories into prompt context. Load only the narrow files mapped to the task kind above (programmatically resolved via `selectReferencesForTask()` in `src/app/features/shell/logic/shell-governance-guard.utils.ts`).

## 2. Conflict Resolution Priority Order

When design references disagree (for example, React idioms in `glasscn-components`, Angular 22 examples in `ui-ux-pro-max-skill`, or decorative blur vs. table legibility), resolve in this strict order and document the tradeoff:

1. **PPSTOK operational interaction needs** (fast, unambiguous stock, receiving, purchasing, orders, finance, and AI workflows).
2. **Angular 21 + TypeScript 5.9 compatibility** (standalone components, signals, `OnPush`, zero React/Next runtime, never copy Angular 22-only syntax unverified).
3. **Accessibility & resilience** (WCAG AA contrast >= 4.5:1 for normal text, keyboard-only navigation, `prefers-reduced-motion`, `prefers-reduced-transparency`, CSS-only fallback when WebGL/WebGPU fails).
4. **Maintainability & architecture governance** (`check:arch` effective line caps: UI/utils/models <= 150, services/logic <= 200, tests <= 250; 0 circular dependencies; extensionless TS imports).

## 3. Mandatory Work Unit Contract (Design Brief + Citations)

Every frontend PR or agent work unit MUST record:
1. **Design Brief:** Goal, target viewport(s) (e.g., `1440x900` desktop, `390x844` mobile), affected `AppTab`(s), desired user outcome, and explicit non-goals.
2. **Reference Citations:** Exact repository paths loaded, design decisions adopted, and design decisions deliberately rejected (with reason).
3. **Observable States Checklist:** Confirm `loading`, `empty`, `error`, `offline`, `permission-denied`, and `stale-data` states remain explicit for business screens.
4. **TDD Red/Green Evidence:** Write failing unit/contract tests (`node:test`) before changing behavior, then preserve both failing and passing command evidence.
5. **Visual & Interaction Verification (for visual changes):**
   - Desktop and mobile viewport screenshots at equal comparison dimensions.
   - Keyboard-only navigation check (Tab order, Enter/Space activation, Escape dismissal, focus return).
   - Reduced-motion (`prefers-reduced-motion: reduce`) and reduced-transparency (`prefers-reduced-transparency: reduce`) verification.
   - GPU-disabled / CSS-only fallback verification (screen must never render blank or block tasks).
6. **Two-Pass Review:** Complete a **Design Review** pass (hierarchy, contrast, anti-generic craft, Turkish copy) and a **Code Review** pass (Angular 21 contracts, `check:arch`, storage boundary, tests).

## 4. Mandatory Validation Gate Before Reporting Completion

```bash
bun run verify:frontend-governance   # Submodule SHA pin + license/notice/React/asset check + repo hygiene
bun run typecheck                    # Angular/TypeScript strict check
bun run test:ci                      # Zero-test gate + unit & contract suites
bun run check:arch                   # Layer boundaries, circular deps, line-length limits
bun run index:full && bun run index:check  # Refresh & verify full codebase index and graph
bun run build                        # Angular production bundle verification
```

## 5. Honest Reporting Rule

Final agent reports MUST explicitly separate:
- **Implemented:** Files, symbols, contracts, and documentation created or modified.
- **Locally Tested:** Exact commands executed and observed pass/fail counts.
- **Visually Inspected:** Viewports/states actually rendered and inspected in a real browser (never fabricate or imply screenshots not captured).
- **Externally Unverified:** Checks requiring external hardware, WebGPU drivers, real Firebase tenants, or CI runners not available in the local sandbox.
