# ADR-007: In-Page Workspace Window Manager & Staged Route-to-Window Adapter

- **Status:** Accepted
- **Date:** 2026-12-22
- **Scope:** `src/app/features/shell/`, `src/app/core/state/app-ui.service.ts`.
- **Governs:** `00-program-charter.md`.

## Context
PPSTOK serves 21 operational routes (`AppTab`) spanning Inventory, Orders, Purchasing, Cari Finance, Subcontracting, Planning, AISRP Scanner, and AI Assistant. Replacing the existing sidebar/header shell in a single big-bang rewrite risks disrupting high-frequency warehouse and finance workflows, breaking direct URLs, or creating competing z-index/header layers across feature domains.

## Decision
1. **Shell-Owned Workspace Platform:** Frontend platform (`src/app/features/shell/`) owns the app registry, Z0–Z9 layer scale, floating header/dock, overlay coordination, and deterministic window manager state transitions. Feature modules own only the business views rendered inside an app window and MUST NOT mount competing global headers, docks, or window managers.
2. **Staged Route-to-Window Adapter:** All 21 `AppTab` routes are registered in `FRONTEND_ROUTE_MIGRATION_REGISTRY` (`src/app/features/shell/logic/shell-migration-registry.utils.ts`) with explicit `appId`, `owner`, migration `wave`, `deepLinkPath`, and `rollbackTarget: 'legacy'`.
3. **High-Frequency First Wave:** High-frequency operational workflows migrate first (`W5-P1`: `dashboard`, `stoklar`, `stok_sihirbazi`, `mal_kabul`, `ai_asistan`), followed by purchasing/orders/finance (`W5-P2`) and secondary/analytics/tools (`W5-P3`).
4. **URL Identity & Escape Route:** Browser deep links and page refreshes MUST resolve deterministically to the target business view. A feature-flagged shell switch (`legacy` default escape route vs. `workspace` opt-in via `?shell=workspace` or workspace preference) stays active until all acceptance gates pass.
5. **Human-in-the-Loop AI Proposals:** AI agents may propose window layouts, split views, filters, or shortcuts, but only explicit user confirmation persists or executes consequential workspace or business actions.

## Consequences
- Incremental, reversible rollout with zero disruption to existing Firestore domain commands, RBAC guards, or WASM engines.
- Every production route has a documented migration owner, target wave, and one-click/query-param rollback to the legacy shell.
