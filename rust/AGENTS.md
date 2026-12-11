# Rust Workspace Governance Guide (`rust/crates/`)

This workspace contains three zero-dependency Rust crates powering the ERP core and governance tooling:
1. `rust/crates/siparis-domain` (`rlib`): Pure deterministic ERP domain logic (currency, financials, order status, inventory, vendor KPIs, Cari reconciliation, purchasing optimization, CSV/shipment parsing, Turkish search/text transforms). Zero `unsafe` code.
2. `rust/crates/siparis-wasm` (`cdylib` + `rlib` -> `src/assets/wasm/siparis_engine.wasm`): WebAssembly C-ABI FFI bridge exposing 36 `#[no_mangle] pub extern "C"` entry points. All `unsafe` pointer conversions are strictly confined here with `# Safety` contracts.
3. `rust/crates/siparis-cli` (`bin` -> `target/release/siparis-cli`): Native Rust governance CLI for `arch-check`, `index-check` (FIPS 180-4 SHA-256), `index-query`, and `audit`.

## Rules
- Keep every `.rs` module `<= 200` effective lines (test files `<= 250`).
- Zero external crates; stdlib only for deterministic builds and minimal WASM size.
- Run `npm run check:rust && npm run build:wasm && npm run build:cli && npm test` after any Rust change.
