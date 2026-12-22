# ADR-009: Workspace Persistence Separation from Business Data

- **Status:** Accepted
- **Date:** 2026-12-22
- **Scope:** `src/app/features/shell/logic/`, `src/app/core/state/`, `firestore.rules`.
- **Governs:** `00-program-charter.md`, `ADR-001-source-of-truth-phase-a-firestore.md`.

## Context
A desktop-style workspace stores user-specific UI state: active shell mode (`legacy` vs. `workspace`), open window geometry, split ratios, pinned dock apps, density preference, theme/material preference, and saved layout presets. Mixing these client preferences into authoritative ERP Firestore collections (`stoklar`, `stockItems`, `inventoryLedger`, `stockReceipts`, `siparisler`, `cariler`, `fasonIsler`, `integrationOutbox`) would risk schema pollution, unauthorized writes, or accidental overwrite of audited inventory and financial records.

## Decision
1. **Strict Storage Domain Boundary:** Workspace UI preferences and ERP business facts MUST remain completely separate storage domains.
2. **Versioned Preference Namespace:** Local client workspace preferences MUST use keys prefixed with `ppstok.workspace.` and include a schema version suffix (e.g., `ppstok.workspace.shellMode.v1`, `ppstok.workspace.layout.v1`, `ppstok.workspace.prefs.v1`).
3. **Forbidden Business Collection Overlap:** `assertWorkspacePrefKey()` (`src/app/features/shell/logic/shell-governance-guard.utils.ts`) explicitly blocks any preference writer from targeting authoritative ERP collection names or outbox tables.
4. **Resilient Degradation & Reset:** Corrupt, outdated, or quota-exceeded workspace preference payloads MUST gracefully fall back to deterministic defaults without affecting authentication, Firestore subscriptions, or active business transactions.
5. **Future Optional Cloud Sync:** If cross-device workspace preference sync is introduced in a later wave, it MUST live under a dedicated user-scoped preference document (e.g. `users/{uid}/workspacePreferences/{profileId}`) validated by strict Firestore Security Rules and strictly isolated from tenant ERP records.

## Consequences
- Zero risk of UI layout changes mutating or corrupting inventory, procurement, or financial ledgers.
- Workspace state schemas can evolve independently via versioned migrations with safe fallback to factory defaults.
