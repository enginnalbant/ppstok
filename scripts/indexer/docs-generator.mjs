import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function generateAllDocs(outDir, data, graphPaths) {
  const reportsDir = join(outDir, 'reports');
  mkdirSync(reportsDir, { recursive: true });

  const { meta, files, symbols, dependencies, modules, apis, database, tests, health } = data;

  // 1. README.md
  writeFileSync(
    join(outDir, 'README.md'),
    [
      '# Codebase Intelligence & Navigation Hub',
      '',
      `Generated at \`${meta.generated_at}\` | Commit: \`${meta.git_commit}\` | Schema: \`v${meta.schema_version}\``,
      '',
      '## Quick Navigation',
      '- [INDEX.md](./INDEX.md) — Master catalog of all generated indexes, docs, and graphs',
      '- [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md) — Stack, scale, and language breakdown',
      '- [ARCHITECTURE.md](./ARCHITECTURE.md) — Layered architecture, boundaries, and runtime flow',
      '- [MODULE_CATALOG.md](./MODULE_CATALOG.md) — Every feature and core module',
      '- [ENGINE_CATALOG.md](./ENGINE_CATALOG.md) — Shared engines (domain, PDF, import/export, WASM)',
      '- [API_CATALOG.md](./API_CATALOG.md) — Firestore streams, Rust WASM FFI exports, external APIs',
      '- [DATABASE_CATALOG.md](./DATABASE_CATALOG.md) — Firestore collections, models, and consumers',
      '- [DEPENDENCY_CATALOG.md](./DEPENDENCY_CATALOG.md) — Static/dynamic dependencies & health',
      '- [TEST_CATALOG.md](./TEST_CATALOG.md) — Test suites, coverage mapping, and gaps',
      '- [RUST_ARCHITECTURE.md](./RUST_ARCHITECTURE.md) — Rust crate and WebAssembly integration',
      '- [THIRD_PARTY_INTEGRATIONS.md](./THIRD_PARTY_INTEGRATIONS.md) — External libraries & services',
      '',
      '## CLI Search & Refresh',
      '```bash',
      'npm run index:build                    # Incremental index refresh',
      'npm run index:full                     # Full deterministic rebuild',
      'npm run index:check                    # Verify index freshness & health (CI gate)',
      'npm run index:query -- search <term>   # Search files, symbols, modules',
      'npm run index:query -- symbol <name>   # Exact symbol lookup with line numbers',
      'npm run index:query -- impact <path>   # Reverse dependencies & affected tests',
      '```',
      ''
    ].join('\n')
  );

  // 2. INDEX.md
  writeFileSync(
    join(outDir, 'INDEX.md'),
    [
      '# Master Codebase Index',
      '',
      '## Machine-Readable Indexes (`docs/codebase/indexes/`)',
      '- `files.json` — Complete file registry with hashes, lines, language, module, layer, symbols',
      '- `symbols.json` — AST-extracted symbol registry with exact `start_line` / `end_line`',
      '- `dependencies.json` — Confirmed static, runtime dynamic, and module-level dependency graph',
      '- `modules.json` — Module boundaries, responsibilities, and file counts',
      '- `apis.json` — Firestore data APIs, Rust WASM FFI exports, and external HTTP calls',
      '- `database.json` — Firestore collections, TypeScript models, and read/write consumers',
      '- `tests.json` — Unit test suites, cases, and source-to-test mapping',
      '- `graph.json` — Programmatic nodes & edges graph',
      '',
      '## Generated Graphs (`docs/codebase/graphs/`)',
      ...graphPaths.map(p => `- [${p.replace('docs/codebase/', '')}](./${p.replace('docs/codebase/', '')})`),
      '',
      '## Health & Audit Reports (`docs/codebase/reports/`)',
      '- [INDEXING_REPORT.md](./reports/INDEXING_REPORT.md)',
      '- [COVERAGE_REPORT.md](./reports/COVERAGE_REPORT.md)',
      '- [INDEX_HEALTH.md](./reports/INDEX_HEALTH.md)',
      ''
    ].join('\n')
  );

  // 3. PROJECT_OVERVIEW.md
  const langRows = Object.entries(files.summary.by_language)
    .sort((a, b) => b[1] - a[1])
    .map(([lang, count]) => `| ${lang} | ${count} |`);
  writeFileSync(
    join(outDir, 'PROJECT_OVERVIEW.md'),
    [
      '# Project Overview',
      '',
      '- **Application:** Angular 21 + Tailwind CSS v4 + Firebase Firestore + Rust/WASM ERP (Order, Inventory, Purchasing, Cari, Fason, Workspace tracking)',
      '- **Architecture Style:** Modular monolith SPA with reactive Signals, `OnPush` standalone components, pure domain utilities, and a compiled Rust WebAssembly compute engine (`siparis_engine.wasm`).',
      `- **Indexed Files:** ${files.summary.total_indexed} (Excluded: ${files.summary.total_excluded})`,
      `- **Indexed Symbols:** ${symbols.summary.total_symbols}`,
      `- **Modules:** ${modules.modules.length}`,
      '',
      '## Language Distribution',
      '| Language | Files |',
      '|---|---:|',
      ...langRows,
      ''
    ].join('\n')
  );

  // 4. ARCHITECTURE.md
  writeFileSync(
    join(outDir, 'ARCHITECTURE.md'),
    [
      '# Application Architecture',
      '',
      '## Entry Points',
      '- `src/main.ts` — Initializes Rust/WASM engine (`initWasmEngine`) and bootstraps `App`.',
      '- `src/app/app.ts` & `src/app/app.html` — Thin root shell composing navigation, 19 feature tabs, global modals, and shared autocomplete datalists.',
      '',
      '## Enforced Architectural Layers',
      'Enforced automatically by native Rust `siparis-cli arch-check` (`npm run check:arch`):',
      '1. **`src/app/models/`** — Shared TypeScript domain interfaces (zero internal imports).',
      '2. **`src/app/core/`** — Shared infrastructure (`state/`, `database/`, `domain/`, `wasm/`, `pdf/`, `import-export/`, `charts/`, `seed/`). Cannot import `features/` or `app.ts`.',
      '3. **`src/app/features/`** — Self-contained vertical feature slices (`components/`, `modals/`, `services/`, `logic/`, `*.barrel.ts`). Cannot import `app.ts`.',
      '4. **`rust/crates/`** — Zero-dependency Rust workspace (`siparis-domain`, `siparis-wasm` -> `siparis_engine.wasm`, and native `siparis-cli`).',
      '',
      '## State Management',
      '- `AppStoreService` (`src/app/core/state/app-store.service.ts`) owns all 19 Firestore collection signals.',
      '- `AppUiService` (`src/app/core/state/app-ui.service.ts`) owns navigation, confirm modal, and print preview state.',
      '- Each feature owns its local UI/form state in dedicated `@Injectable({ providedIn: "root" })` services.',
      '',
      'See [GLOBAL_ARCHITECTURE.md](./graphs/GLOBAL_ARCHITECTURE.md) and [DATA_FLOW.md](./graphs/DATA_FLOW.md).',
      ''
    ].join('\n')
  );

  // 5. DIRECTORY_MAP.md
  const dirCounts = new Map();
  for (const f of files.files) {
    const dir = f.directory || '.';
    dirCounts.set(dir, (dirCounts.get(dir) || 0) + 1);
  }
  writeFileSync(
    join(outDir, 'DIRECTORY_MAP.md'),
    [
      '# Directory Map',
      '',
      '| Directory | Indexed Files |',
      '|---|---:|',
      ...[...dirCounts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, c]) => `| \`${d}\` | ${c} |`),
      ''
    ].join('\n')
  );

  // 6. MODULE_CATALOG.md
  writeFileSync(
    join(outDir, 'MODULE_CATALOG.md'),
    [
      '# Module Catalog',
      '',
      '| Module | Files | Services | Components/Modals | Logic/Utils | Tests |',
      '|---|---:|---:|---:|---:|---:|',
      ...modules.modules.map(
        m =>
          `| \`${m.name}\` | ${m.file_count} | ${m.services.length} | ${m.components.length} | ${m.logic_files.length} | ${m.test_files.length} |`
      ),
      ''
    ].join('\n')
  );

  // 7. ENGINE_CATALOG.md
  const coreMods = modules.modules.filter(m => m.name.startsWith('core/') || m.name.startsWith('rust/'));
  writeFileSync(
    join(outDir, 'ENGINE_CATALOG.md'),
    [
      '# Shared Engines & Core Infrastructure Catalog',
      '',
      ...coreMods.flatMap(m => [
        `## \`${m.name}\``,
        `- **Files (${m.file_count}):** ${m.files.slice(0, 12).map(f => `\`${f}\``).join(', ')}${m.files.length > 12 ? ` (+${m.files.length - 12} more)` : ''}`,
        ''
      ])
    ].join('\n')
  );

  // 8. API_CATALOG.md
  writeFileSync(
    join(outDir, 'API_CATALOG.md'),
    [
      '# API & Integration Catalog',
      '',
      '> **Architecture Note:** This application is a client-side Angular SPA backed directly by Firebase Cloud Firestore and a local Rust/WASM compute engine. There is no custom HTTP backend server.',
      '',
      `## Rust / WASM FFI Exports (${apis.wasm_exports.length})`,
      '| Export Symbol | File | Lines | Signature |',
      '|---|---|---|---|',
      ...apis.wasm_exports.map(w => `| \`${w.symbol}\` | \`${w.file}\` | L${w.start_line}-L${w.end_line} | \`${w.signature}\` |`),
      '',
      `## Firestore Data Streams & Mutations (${apis.firestore_methods.length} methods on \`Db\`)`,
      ...apis.firestore_methods.map(m => `- \`Db.${m.symbol}\` (\`${m.file}\`:L${m.start_line})`),
      '',
      `## External HTTP / Fetch Calls (${apis.external_calls.length})`,
      ...(apis.external_calls.length
        ? apis.external_calls.map(c => `- \`${c.file}\`:L${c.line} — \`${c.call}(${c.target})\``)
        : ['- None detected.']),
      ''
    ].join('\n')
  );

  // 9. DATABASE_CATALOG.md
  writeFileSync(
    join(outDir, 'DATABASE_CATALOG.md'),
    [
      '# Database & Model Catalog',
      '',
      '> **Provenance Note:** Uses Firebase Cloud Firestore (`src/app/core/database/db.service.ts`) and TypeScript domain models (`src/app/models/`). No InvenTree database tables or upstream InvenTree components exist in this repository.',
      '',
      `## Firestore Collections (${database.collections.length})`,
      '| Collection | Referenced In |',
      '|---|---|',
      ...database.collections.map(c => `| \`${c.name}\` | ${c.referenced_in.map(f => `\`${f}\``).join(', ')} |`),
      '',
      `## Domain Models (${database.models.length})`,
      '| Model | File | Lines |',
      '|---|---|---|',
      ...database.models.map(m => `| \`${m.symbol}\` | \`${m.file}\` | L${m.start_line}-L${m.end_line} |`),
      '',
      'See [DATABASE_RELATIONSHIPS.md](./graphs/DATABASE_RELATIONSHIPS.md).',
      ''
    ].join('\n')
  );

  // 10. DEPENDENCY_CATALOG.md
  writeFileSync(
    join(outDir, 'DEPENDENCY_CATALOG.md'),
    [
      '# Dependency Catalog',
      '',
      `- **Confirmed Static File Edges:** ${dependencies.summary.confirmed_static_edges}`,
      `- **Runtime Dynamic Edges:** ${dependencies.summary.runtime_dynamic_edges}`,
      `- **Circular Dependencies:** ${dependencies.circular_dependencies.length}`,
      `- **Layer Boundary Violations:** ${dependencies.boundary_violations.length}`,
      '',
      '## Most Depended-On Internal Files (Fan-In)',
      '| File | Incoming Static Imports |',
      '|---|---:|',
      ...dependencies.high_coupling.slice(0, 15).map(h => `| \`${h.file}\` | ${h.fan_in} |`),
      ''
    ].join('\n')
  );

  // 11. TEST_CATALOG.md
  writeFileSync(
    join(outDir, 'TEST_CATALOG.md'),
    [
      '# Test & Validation Catalog',
      '',
      `- **Test Files:** ${tests.summary.total_test_files}`,
      `- **Total Test Cases:** ${tests.summary.total_test_cases}`,
      `- **Node Unit Test Command:** \`npm test\``,
      `- **Rust Unit Test Command:** \`npm run check:rust\``,
      '',
      '## Test Files',
      '| File | Framework | Cases | Tested Modules |',
      '|---|---|---:|---|',
      ...tests.test_files.map(t => `| \`${t.file}\` | ${t.framework} | ${t.cases.length} | ${t.tested_modules.join(', ') || 'inferred'} |`),
      '',
      '## Modules Without Direct Unit Tests',
      ...tests.untested_modules.map(m => `- \`${m}\``),
      ''
    ].join('\n')
  );

  // 12. RUST_ARCHITECTURE.md
  const rustFiles = files.files.filter(f => f.language === 'rust');
  writeFileSync(
    join(outDir, 'RUST_ARCHITECTURE.md'),
    [
      '# Rust / WebAssembly & Native CLI Architecture',
      '',
      '- **Workspace (`Cargo.toml`):** Three zero-dependency crates: `rust/crates/siparis-domain` (pure ERP core), `rust/crates/siparis-wasm` (`cdylib` + `rlib`), and `rust/crates/siparis-cli` (native governance CLI).',
      '- **Compiled Artifacts:** `src/assets/wasm/siparis_engine.wasm` (WASM) and `target/release/siparis-cli` (native binary).',
      '- **TypeScript Bridges:** `src/app/core/wasm/{wasm-types,wasm-engine,wasm-analytics,wasm-cari-purchasing,wasm-text}.ts` (async init in `src/main.ts` with pure-TS fallback).',
      '',
      '## Rust Source Modules',
      '| File | Lines | Public Exports |',
      '|---|---:|---|',
      ...rustFiles.map(f => `| \`${f.path}\` | ${f.lines} | ${f.exports.slice(0, 8).map(e => `\`${e}\``).join(', ')} |`),
      '',
      'See [RUST_INTEGRATION.md](./graphs/RUST_INTEGRATION.md).',
      ''
    ].join('\n')
  );

  // 13. THIRD_PARTY_INTEGRATIONS.md
  writeFileSync(
    join(outDir, 'THIRD_PARTY_INTEGRATIONS.md'),
    [
      '# Third-Party Integrations & Dependencies',
      '',
      '| Package | Purpose |',
      '|---|---|',
      '| `@angular/*` (v21) | Standalone component framework, Signals, ReactiveForms, Material Icons, CDK |',
      '| `firebase` (v11) | Cloud Firestore realtime database & batch persistence |',
      '| `d3` (v7) | Dashboard monthly trend bar chart and category donut chart |',
      '| `jspdf` + `jspdf-autotable` | Client-side Unicode PDF report generation |',
      '| `xlsx` | Excel spreadsheet import/export |',
      '| `html5-qrcode` | Barcode/QR scanner in Requisition modal |',
      '| `tailwindcss` (v4) | Utility-first styling |',
      ''
    ].join('\n')
  );

  // 14. Reports
  writeFileSync(
    join(reportsDir, 'INDEXING_REPORT.md'),
    [
      '# Indexing Report',
      '',
      `- **Generated At:** \`${meta.generated_at}\``,
      `- **Git Commit:** \`${meta.git_commit}\``,
      `- **Mode:** \`${meta.mode}\``,
      `- **Duration:** ${meta.duration_ms} ms`,
      `- **Total Repository Files Discovered:** ${files.summary.total_discovered}`,
      `- **Total Source Files Indexed:** ${files.summary.total_indexed}`,
      `- **Total Files Excluded:** ${files.summary.total_excluded}`,
      `- **Incremental Cache Hits:** ${meta.cache_hits}`,
      `- **Re-parsed Files:** ${meta.reparsed_files}`,
      `- **Total Symbols Indexed:** ${symbols.summary.total_symbols}`,
      `- **Parsing Failures:** ${health.parsing_failures.length}`,
      ''
    ].join('\n')
  );

  writeFileSync(
    join(reportsDir, 'COVERAGE_REPORT.md'),
    [
      '# Test Coverage & Gap Report',
      '',
      `- **Confirmed Test Files:** ${tests.summary.total_test_files}`,
      `- **Confirmed Test Cases:** ${tests.summary.total_test_cases}`,
      `- **Modules with Confirmed Tests:** ${tests.tested_modules.length}`,
      `- **Modules Without Direct Unit Tests:** ${tests.untested_modules.length}`,
      '',
      '## Priority Gaps',
      '- Feature services (`features/*/services/*.service.ts`) rely on TypeScript typechecking, `ngc` template checking, and browser E2E smoke tests rather than isolated unit tests.',
      '- Core pure logic (`core/domain/`, `core/wasm/`, `rust/crates/*`) and feature WASM consumers have confirmed unit & WASM-parity test coverage.',
      ''
    ].join('\n')
  );

  writeFileSync(
    join(reportsDir, 'INDEX_HEALTH.md'),
    [
      '# Index Health Report',
      '',
      `- **Status:** \`${health.status}\``,
      `- **Stale Files:** ${health.stale_files.length}`,
      `- **Missing Files:** ${health.missing_files.length}`,
      `- **Parsing Failures:** ${health.parsing_failures.length}`,
      `- **Circular Dependencies:** ${dependencies.circular_dependencies.length}`,
      `- **Boundary Violations:** ${dependencies.boundary_violations.length}`,
      `- **Unsupported / Unindexed Files:** ${health.unindexed_files.length}`,
      '',
      '## Exclusion Policy Summary',
      '- Excluded directories: `node_modules`, `dist`, `.angular`, `.git`, `target`, `build`, `coverage`',
      '- Excluded sensitive/secret patterns: `.env*`, `*.pem`, `*.key`, `firebase-applet-config.json`',
      '- Excluded binary assets: `.wasm`, images, archives, object files',
      ''
    ].join('\n')
  );
}
