# AI_CHANGE_PROTOCOL.md — Code Change & Synchronization Lifecycle

## 1. Pre-Change Inspection & Impact Analysis
Before modifying code, build a concise internal change map identifying:
- Target files, symbols, services, and shared engines.
- **Confirmed static dependencies** (`npm run index:query -- impact <path>`).
- **Potential / runtime relationships** (Firestore collection listeners in `AppStoreService`, WASM FFI exports in `wasm-engine.ts`, Angular `@Component` template selectors, dynamic `import()`).
- Associated unit tests (`npm run index:query -- tests <module>`).

Stop and ask the user **only** if a change risks data loss, irreversible database changes, or a major architectural incompatibility.

## 2. Architecture-Compliant Implementation
- Follow strict layer boundaries (`models` -> `core` -> `features` -> `app.ts`).
- Respect effective-line limits enforced by `scripts/check-architecture.mjs`:
  - UI components / utilities / models: target 100, max **150** lines.
  - Services / business logic / DB / Rust modules: target 150, max **200** lines.
  - Tests: target 200, max **250** lines.
- Use extensionless TypeScript imports. Maintain 0 circular dependencies.
- Preserve existing comments, API contracts, and Firestore collection schemas.

## 3. Post-Implementation Synchronization Matrix
| Change Type | Required Action |
|---|---|
| New / deleted / renamed source file | Run `npm run index:build` (updates `files.json`, `symbols.json`, `dependencies.json`, `modules.json`, graphs, reports) |
| Function / class / signal / method signature or line change | Run `npm run index:build` (re-parses modified file via SHA-256 hash) |
| Rust crate / WASM FFI export change | Run `npm run check:rust && npm run build:wasm && npm run index:build` |
| Firestore collection or `src/app/models/` change | Run `npm run index:build` and verify `docs/codebase/DATABASE_CATALOG.md` |
| Layer boundary or major module change | Run `npm run check:arch && npm run index:full` |
| Internal-only tweak (no structure/symbol/dep change) | Run `npm run check:all && npm run index:build` (updates file hash so `index:check` passes) |

## 4. Mandatory Final Gate
No task is complete until:
1. Code validation passes (`npm run check:all`).
2. Index freshness passes (`npm run index:check`).
3. No unexecuted test or indexing step is claimed as passed.
