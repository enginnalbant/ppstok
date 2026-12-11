# Application Architecture

## Entry Points
- `src/main.ts` — Initializes Rust/WASM engine (`initWasmEngine`) and bootstraps `App`.
- `src/app/app.ts` & `src/app/app.html` — Thin root shell composing navigation, 19 feature tabs, global modals, and shared autocomplete datalists.

## Enforced Architectural Layers
Enforced automatically by native Rust `siparis-cli arch-check` (`npm run check:arch`):
1. **`src/app/models/`** — Shared TypeScript domain interfaces (zero internal imports).
2. **`src/app/core/`** — Shared infrastructure (`state/`, `database/`, `domain/`, `wasm/`, `pdf/`, `import-export/`, `charts/`, `seed/`). Cannot import `features/` or `app.ts`.
3. **`src/app/features/`** — Self-contained vertical feature slices (`components/`, `modals/`, `services/`, `logic/`, `*.barrel.ts`). Cannot import `app.ts`.
4. **`rust/crates/`** — Zero-dependency Rust workspace (`siparis-domain`, `siparis-wasm` -> `siparis_engine.wasm`, and native `siparis-cli`).

## State Management
- `AppStoreService` (`src/app/core/state/app-store.service.ts`) owns all 19 Firestore collection signals.
- `AppUiService` (`src/app/core/state/app-ui.service.ts`) owns navigation, confirm modal, and print preview state.
- Each feature owns its local UI/form state in dedicated `@Injectable({ providedIn: "root" })` services.

See [GLOBAL_ARCHITECTURE.md](./graphs/GLOBAL_ARCHITECTURE.md) and [DATA_FLOW.md](./graphs/DATA_FLOW.md).
