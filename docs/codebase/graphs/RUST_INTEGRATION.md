# Rust / WebAssembly & CLI Integration Graph

```mermaid
flowchart LR
  subgraph Domain["rust/crates/siparis-domain/src/"]
    currency["currency.rs"]
    financial["financial.rs"]
    order_status["order_status.rs"]
    inventory["inventory.rs"]
    vendor_kpi["vendor_kpi.rs"]
    reconciliation["reconciliation.rs"]
    purchasing["purchasing.rs"]
    csv_fields["csv_fields.rs"]
    search["search.rs"]
    text_tools["text_tools.rs"]
  end
  subgraph WasmCrate["rust/crates/siparis-wasm/src/"]
    w_lib["lib.rs (Legacy + Core C-ABI)"]
    w_an["ffi_analytics.rs (Batch/Cari/Purchasing)"]
    w_tx["ffi_text.rs (UTF-8 Text/CSV/Mojibake)"]
  end
  subgraph CliCrate["rust/crates/siparis-cli/src/"]
    c_main["main.rs (arch-check, index-check, index-query, audit)"]
  end
  WasmBin["src/assets/wasm/siparis_engine.wasm"]
  CliBin["target/release/siparis-cli"]
  Bridges["core/wasm/{wasm-engine,wasm-analytics,wasm-cari-purchasing,wasm-text}.ts"]
  Init["src/main.ts (initWasmEngine)"]
  Consumers["Domain, Import/Export, Cari, Purchasing, Inventory, Tools"]
  WasmCrate --> Domain
  CliCrate --> Domain
  WasmCrate -->|"cargo build -p siparis-wasm (41 exports)"| WasmBin
  CliCrate -->|"cargo build -p siparis-cli --release"| CliBin
  Init -->|"async fetch + instantiate"| Bridges
  Bridges --> WasmBin
  Consumers -->|"TS fallback if unloaded"| Bridges
```
