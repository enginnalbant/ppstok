# Test Coverage & Gap Report

- **Confirmed Test Files:** 69
- **Confirmed Test Cases:** 307
- **Modules with Confirmed Tests:** 24
- **Modules Without Direct Unit Tests:** 15

## Priority Gaps
- Feature services (`features/*/services/*.service.ts`) rely on TypeScript typechecking, `ngc` template checking, and browser E2E smoke tests rather than isolated unit tests.
- Core pure logic (`core/domain/`, `core/wasm/`, `rust/crates/*`) and feature WASM consumers have confirmed unit & WASM-parity test coverage.
