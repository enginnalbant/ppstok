# Global Application Architecture Graph

Generated directly from indexed repository metadata.

```mermaid
flowchart TB
  subgraph Browser["Angular 21 SPA (Browser)"]
    Entry["src/main.ts -> App (app.ts / app.html)"]
    Shell["Shell & Navigation (features/shell)"]
    Dash["Dashboard & D3 Charts (features/dashboard)"]
    Features["Feature Modules: orders, inventory, purchasing, cari, fason, mal-kabul, islerim, tools, local-db"]
    State["Core State (AppStoreService, AppUiService)"]
    Domain["Core Domain & Engines (domain, pdf, import-export, charts, seed)"]
    WasmBridge["Modular WASM Bridges (core/wasm/*.ts)"]
    Models["Shared Models (src/app/models)"]
  end
  subgraph Rust["Rust Workspace (Cargo.toml)"]
    DomainCrate["rust/crates/siparis-domain (pure ERP core)"]
    WasmCrate["rust/crates/siparis-wasm (siparis_engine.wasm)"]
    CliCrate["rust/crates/siparis-cli (native governance CLI)"]
  end
  subgraph Cloud["External & Cloud Services"]
    Firestore["Firebase Cloud Firestore (19 collections)"]
    Gemini["External Translation / AI API (optional)"]
  end
  Entry --> Shell
  Entry --> Dash
  Entry --> Features
  Shell --> State
  Dash --> State
  Features --> State
  Features --> Domain
  Domain --> WasmBridge
  Features --> WasmBridge
  WasmBridge -->|"WASM FFI (41 exports)"| WasmCrate
  WasmCrate --> DomainCrate
  CliCrate --> DomainCrate
  State -->|"Db service (Firestore SDK)"| Firestore
  Domain --> Models
  Features --> Models
  Features -.->|"fetch (optional)"| Gemini
```
