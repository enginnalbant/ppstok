# Core Infrastructure (`src/app/core/`)

Shared, feature-agnostic infrastructure.

## Local Constraints
- **NEVER** import from `src/app/features/` or `src/app/app.ts` (enforced by `npm run check:arch`).
- `state/app-store.service.ts` owns the 19 Firestore collection signals.
- `state/app-ui.service.ts` owns global tab navigation, confirm modal, and print preview state.
- `domain/` contains pure, framework-free TypeScript business logic tested via `npm test`.
- `wasm/wasm-engine.ts` wraps `src/assets/wasm/siparis_engine.wasm` with pure-TS fallbacks when WASM is not yet loaded.
