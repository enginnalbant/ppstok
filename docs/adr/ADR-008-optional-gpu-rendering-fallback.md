# ADR-008: Optional GPU Rendering Adapter & Mandatory CSS-Only Fallback

- **Status:** Accepted
- **Date:** 2026-12-22
- **Scope:** `src/app/features/shell/logic/shell-governance-guard.utils.ts`, `references/frontend-design/liquidGL`.
- **Governs:** `00-program-charter.md`, `02-license-and-attribution-policy.md`, `03-ai-agent-design-workflow.md`.

## Context
Optical liquid-glass refraction inspired by `references/frontend-design/liquidGL` (pinned commit `88f681ab7035fd55b04f63edff1841e32c4199e9`) relies on WebGL/WebGPU canvas capture and shader passes. Warehouse terminals, low-power laptops, headless CI browsers, and accessibility configurations (`prefers-reduced-motion`, `prefers-reduced-transparency`) frequently lack reliable GPU contexts or explicitly disable translucency and motion effects. Furthermore, `liquidGL`'s root LICENSE explicitly excludes its demo `assets/` directory.

## Decision
1. **Progressive Enhancement Baseline (CSS First):** Every PPSTOK workspace surface, window frame, header, dock, and overlay MUST render completely and legibly using pure HTML and CSS (`css-only` mode) with zero WebGL/WebGPU dependency.
2. **Selective Functional-Layer Adapter:** Optional GPU optical refraction (`gpu-enhanced` mode) may attach only to designated floating chrome elements (dock, floating command pill, selected modal backdrop lenses) behind a PPSTOK adapter interface — never as a global CSS reset or over dense ERP data tables.
3. **Deterministic Capability & Accessibility Fallback:** `resolveVisualCapabilityMode()` deterministically resolves rendering tier:
   - `reduced-a11y` (opaque high-contrast surfaces, zero decorative motion) whenever `prefersReducedMotion` or `prefersReducedTransparency` is enabled.
   - `css-only` whenever WebGL/WebGPU is unavailable, context creation fails, viewport is narrow/constrained, or the user disables GPU effects.
   - `gpu-enhanced` only when hardware capability, accessibility settings, and explicit user/flag opt-in all allow it.
4. **Asset Exclusion Compliance:** Zero files from `references/frontend-design/liquidGL/assets/` (demo audio, fonts, media) may be copied into `src/` or `public/`.

## Consequences
- A GPU driver error, context loss, or software renderer can never blank the screen or block inventory, receiving, or finance transactions.
- Automated tests can deterministically validate all three visual tiers (`reduced-a11y`, `css-only`, `gpu-enhanced`) without requiring physical GPU hardware.
