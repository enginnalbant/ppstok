import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function safeId(str) {
  return str.replace(/[^a-zA-Z0-9_]/g, '_');
}

export function generateAllGraphs(outDir, data) {
  const graphsDir = join(outDir, 'graphs');
  const modGraphsDir = join(graphsDir, 'modules');
  mkdirSync(modGraphsDir, { recursive: true });

  const generated = [];

  // 1. Global Architecture Graph
  const globalMd = [
    '# Global Application Architecture Graph',
    '',
    'Generated directly from indexed repository metadata.',
    '',
    '```mermaid',
    'flowchart TB',
    '  subgraph Browser["Angular 21 SPA (Browser)"]',
    '    Entry["src/main.ts -> App (app.ts / app.html)"]',
    '    Shell["Shell & Navigation (features/shell)"]',
    '    Dash["Dashboard & D3 Charts (features/dashboard)"]',
    '    Features["Feature Modules: orders, inventory, purchasing, cari, fason, mal-kabul, islerim, tools, local-db"]',
    '    State["Core State (AppStoreService, AppUiService)"]',
    '    Domain["Core Domain & Engines (domain, pdf, import-export, charts, seed)"]',
    '    WasmBridge["Modular WASM Bridges (core/wasm/*.ts)"]',
    '    Models["Shared Models (src/app/models)"]',
    '  end',
    '  subgraph Rust["Rust Workspace (Cargo.toml)"]',
    '    DomainCrate["rust/crates/siparis-domain (pure ERP core)"]',
    '    WasmCrate["rust/crates/siparis-wasm (siparis_engine.wasm)"]',
    '    CliCrate["rust/crates/siparis-cli (native governance CLI)"]',
    '  end',
    '  subgraph Cloud["External & Cloud Services"]',
    '    Firestore["Firebase Cloud Firestore (19 collections)"]',
    '    Gemini["External Translation / AI API (optional)"]',
    '  end',
    '  Entry --> Shell',
    '  Entry --> Dash',
    '  Entry --> Features',
    '  Shell --> State',
    '  Dash --> State',
    '  Features --> State',
    '  Features --> Domain',
    '  Domain --> WasmBridge',
    '  Features --> WasmBridge',
    `  WasmBridge -->|"WASM FFI (${(data.apis.wasm_exports || []).length} exports)"| WasmCrate`,
    '  WasmCrate --> DomainCrate',
    '  CliCrate --> DomainCrate',
    '  State -->|"Db service (Firestore SDK)"| Firestore',
    '  Domain --> Models',
    '  Features --> Models',
    '  Features -.->|"fetch (optional)"| Gemini',
    '```',
    ''
  ].join('\n');
  writeFileSync(join(graphsDir, 'GLOBAL_ARCHITECTURE.md'), globalMd);
  generated.push('docs/codebase/graphs/GLOBAL_ARCHITECTURE.md');

  // 2. Module Dependency Graph (computed from confirmed static module edges)
  const modEdges = data.dependencies.module_edges || [];
  const modLines = [
    '# Module Dependency Graph',
    '',
    'Generated from confirmed static TypeScript & Rust imports (`dependencies.json`).',
    '',
    '```mermaid',
    'flowchart LR'
  ];
  for (const e of modEdges) {
    if (e.from === e.to) continue;
    modLines.push(`  ${safeId(e.from)}["${e.from}"] -->|${e.count}| ${safeId(e.to)}["${e.to}"]`);
  }
  modLines.push('```', '');
  writeFileSync(join(graphsDir, 'MODULE_DEPENDENCIES.md'), modLines.join('\n'));
  generated.push('docs/codebase/graphs/MODULE_DEPENDENCIES.md');

  // 3. Engine Dependency Graph
  const engineEdges = modEdges.filter(
    e => e.to.startsWith('core/') || e.to.startsWith('rust/') || e.from.startsWith('core/') || e.from.startsWith('rust/')
  );
  const engLines = [
    '# Engine & Core Infrastructure Dependency Graph',
    '',
    '```mermaid',
    'flowchart LR'
  ];
  for (const e of engineEdges) {
    if (e.from === e.to) continue;
    engLines.push(`  ${safeId(e.from)}["${e.from}"] -->|${e.count}| ${safeId(e.to)}["${e.to}"]`);
  }
  engLines.push('```', '');
  writeFileSync(join(graphsDir, 'ENGINE_DEPENDENCIES.md'), engLines.join('\n'));
  generated.push('docs/codebase/graphs/ENGINE_DEPENDENCIES.md');

  // 4. Data Flow Graph
  const dataFlowMd = [
    '# Application Data Flow Graph',
    '',
    '```mermaid',
    'flowchart LR',
    '  UI["Angular OnPush Components (features/*/components, modals)"]',
    '  Svc["Feature Services (signals, forms, actions)"]',
    '  Logic["Pure Logic & Domain Utils (features/*/logic, core/domain)"]',
    '  Wasm["Rust WASM Engine (compute, reconciliation, CSV)"]',
    '  Store["AppStoreService (19 reactive collection signals)"]',
    '  Db["Db Service (core/database/db.service.ts)"]',
    '  FS["Firebase Firestore (realtime onSnapshot + batch writes)"]',
    '  UI -->|"user action"| Svc',
    '  Svc -->|"pure calc"| Logic',
    '  Logic -->|"hot-path FFI"| Wasm',
    '  Svc -->|"save / delete"| Db',
    '  Db -->|"writeDoc / batch"| FS',
    '  FS -->|"onSnapshot stream"| Db',
    '  Db -->|"RxJS Observable"| Store',
    '  Store -->|"Angular Signal"| UI',
    '```',
    ''
  ].join('\n');
  writeFileSync(join(graphsDir, 'DATA_FLOW.md'), dataFlowMd);
  generated.push('docs/codebase/graphs/DATA_FLOW.md');

  // 5. Database Relationship Graph
  const dbLines = [
    '# Database & Firestore Collection Relationship Graph',
    '',
    '```mermaid',
    'erDiagram',
    '  cariler ||--o{ siparisler : "cariId"',
    '  cariler ||--o{ cariHareketleri : "cariId"',
    '  cariler ||--o{ mutabakatlar : "cariId"',
    '  cariler ||--o{ fasonIsler : "subcontractorId"',
    '  cariler ||--o{ cariFasonFiyatlar : "cariId"',
    '  stoklar ||--o{ stokHareketleri : "productCode"',
    '  stoklar ||--o{ talepler : "productCode"',
    '  stoklar ||--o{ cariFasonFiyatlar : "productCode"',
    '  talepler }o--o| plannedOrders : "convertedTo"',
    '  plannedOrders }o--o| siparisler : "approvedOrder"',
    '  notebooks ||--o{ notes : "notebookId"',
    '```',
    ''
  ].join('\n');
  writeFileSync(join(graphsDir, 'DATABASE_RELATIONSHIPS.md'), dbLines);
  generated.push('docs/codebase/graphs/DATABASE_RELATIONSHIPS.md');

  // 6. Rust Integration Graph
  const wasmExports = data.apis.wasm_exports || [];
  const rustLines = [
    '# Rust / WebAssembly & CLI Integration Graph',
    '',
    '```mermaid',
    'flowchart LR',
    '  subgraph Domain["rust/crates/siparis-domain/src/"]',
    '    currency["currency.rs"]',
    '    financial["financial.rs"]',
    '    order_status["order_status.rs"]',
    '    inventory["inventory.rs"]',
    '    vendor_kpi["vendor_kpi.rs"]',
    '    reconciliation["reconciliation.rs"]',
    '    purchasing["purchasing.rs"]',
    '    csv_fields["csv_fields.rs"]',
    '    search["search.rs"]',
    '    text_tools["text_tools.rs"]',
    '  end',
    '  subgraph WasmCrate["rust/crates/siparis-wasm/src/"]',
    '    w_lib["lib.rs (Legacy + Core C-ABI)"]',
    '    w_an["ffi_analytics.rs (Batch/Cari/Purchasing)"]',
    '    w_tx["ffi_text.rs (UTF-8 Text/CSV/Mojibake)"]',
    '  end',
    '  subgraph CliCrate["rust/crates/siparis-cli/src/"]',
    '    c_main["main.rs (arch-check, index-check, index-query, audit)"]',
    '  end',
    '  WasmBin["src/assets/wasm/siparis_engine.wasm"]',
    '  CliBin["target/release/siparis-cli"]',
    '  Bridges["core/wasm/{wasm-engine,wasm-analytics,wasm-cari-purchasing,wasm-text}.ts"]',
    '  Init["src/main.ts (initWasmEngine)"]',
    '  Consumers["Domain, Import/Export, Cari, Purchasing, Inventory, Tools"]',
    '  WasmCrate --> Domain',
    '  CliCrate --> Domain',
    `  WasmCrate -->|"cargo build -p siparis-wasm (${wasmExports.length} exports)"| WasmBin`,
    '  CliCrate -->|"cargo build -p siparis-cli --release"| CliBin',
    '  Init -->|"async fetch + instantiate"| Bridges',
    '  Bridges --> WasmBin',
    '  Consumers -->|"TS fallback if unloaded"| Bridges',
    '```',
    ''
  ].join('\n');
  writeFileSync(join(graphsDir, 'RUST_INTEGRATION.md'), rustLines);
  generated.push('docs/codebase/graphs/RUST_INTEGRATION.md');

  // 7. Module-Specific Graphs
  const targetModules = [
    'features/inventory',
    'features/orders',
    'features/purchasing',
    'features/cari',
    'features/fason',
    'features/islerim',
    'features/dashboard',
    'features/shell'
  ];

  for (const mod of targetModules) {
    const modName = mod.split('/')[1];
    const modFiles = data.files.files.filter(f => f.module === mod && f.language === 'typescript');
    const services = modFiles.filter(f => f.layer === 'service');
    const logic = modFiles.filter(f => f.layer === 'business-logic' || f.layer === 'utility');
    const components = modFiles.filter(f => f.layer === 'ui-component' || f.layer === 'ui-modal');
    const outgoing = modEdges.filter(e => e.from === mod && e.to !== mod);
    const incoming = modEdges.filter(e => e.to === mod && e.from !== mod);

    const lines = [
      `# Module Graph: \`${mod}\``,
      '',
      `- **Services (${services.length}):** ${services.map(f => `\`${f.name}\``).join(', ') || 'none'}`,
      `- **Logic / Utils (${logic.length}):** ${logic.map(f => `\`${f.name}\``).join(', ') || 'none'}`,
      `- **UI Components & Modals (${components.length}):** ${components.length} TypeScript components`,
      '',
      '```mermaid',
      'flowchart LR',
      `  subgraph ${safeId(mod)}["${mod}"]`
    ];
    for (const s of services) lines.push(`    ${safeId(s.name)}["${s.name}"]`);
    for (const l of logic) lines.push(`    ${safeId(l.name)}["${l.name}"]`);
    lines.push('  end');
    for (const e of outgoing) {
      lines.push(`  ${safeId(mod)} -->|${e.count}| ${safeId(e.to)}["${e.to}"]`);
    }
    for (const e of incoming) {
      lines.push(`  ${safeId(e.from)}["${e.from}"] -->|${e.count}| ${safeId(mod)}`);
    }
    lines.push('```', '');

    const targetPath = join(modGraphsDir, `${modName}.md`);
    writeFileSync(targetPath, lines.join('\n'));
    generated.push(`docs/codebase/graphs/modules/${modName}.md`);
  }

  return generated;
}
