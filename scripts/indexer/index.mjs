#!/usr/bin/env node
/**
 * AI-Native Codebase Indexing & Intelligence Engine.
 * Supports:
 *   node scripts/indexer/index.mjs          -> Incremental refresh (SHA-256 cached)
 *   node scripts/indexer/index.mjs --full   -> Full deterministic rebuild
 *   node scripts/indexer/index.mjs --check  -> Stale-index & health validator (CI gate)
 */
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import {
  BINARY_EXTENSIONS,
  classifyLayer,
  classifyModule,
  detectLanguage,
  EXCLUDED_DIRS,
  EXCLUDED_FILES,
  INDEXER_VERSION,
  isSensitiveFile,
  SCHEMA_VERSION,
  SUPPORTED_EXTENSIONS
} from './config.mjs';
import { generateAllDocs } from './docs-generator.mjs';
import { generateAllGraphs } from './graph-generator.mjs';
import { parseGenericFile, parseHtmlFile } from './other-parsers.mjs';
import { parseRustFile } from './rust-parser.mjs';
import { generateTreeIndexAndGraph } from './tree-graph-generator.mjs';
import { parseTypeScriptFile } from './ts-parser.mjs';

const ROOT = process.cwd();
const OUT_DIR = resolve(ROOT, 'docs/codebase');
const INDEX_DIR = join(OUT_DIR, 'indexes');
const CACHE_PATH = join(INDEX_DIR, '.cache.json');

const args = new Set(process.argv.slice(2));
const MODE = args.has('--check') ? 'check' : args.has('--full') ? 'full' : 'incremental';

function getGitCommit() {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return 'unknown';
  }
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex').slice(0, 16);
}

function walkRepo(dir, state) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const rel = relative(ROOT, full).replace(/\\/g, '/');
    if (rel === 'docs/codebase' || rel.startsWith('docs/codebase/')) continue;

    const st = statSync(full);
    if (st.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry)) {
        state.excluded.push({ path: rel + '/', reason: 'excluded-directory' });
        continue;
      }
      walkRepo(full, state);
    } else {
      state.totalDiscovered++;
      if (EXCLUDED_FILES.has(entry)) {
        state.excluded.push({ path: rel, reason: 'excluded-file' });
        continue;
      }
      if (isSensitiveFile(entry)) {
        state.excluded.push({ path: rel, reason: 'sensitive-security-policy' });
        continue;
      }
      const ext = extname(entry).toLowerCase();
      if (BINARY_EXTENSIONS.has(ext)) {
        state.excluded.push({ path: rel, reason: 'binary-asset' });
        continue;
      }
      const isDockerfile = entry === 'Dockerfile' || entry.endsWith('.Dockerfile');
      if (!isDockerfile && !SUPPORTED_EXTENSIONS.has(ext)) {
        state.unindexed.push({ path: rel, reason: `unsupported-extension:${ext || 'none'}` });
        continue;
      }
      state.files.push({ full, rel, size: st.size });
    }
  }
}

function resolveImportPath(fromFile, spec, fileSet) {
  if (!spec.startsWith('.')) return null;
  const base = relative(ROOT, resolve(dirname(resolve(ROOT, fromFile)), spec)).replace(/\\/g, '/');
  for (const cand of [base, `${base}.ts`, `${base}.mjs`, `${base}.js`, `${base}/index.ts`, `${base}.rs`]) {
    if (fileSet.has(cand)) return cand;
  }
  return null;
}

function detectCycles(adj) {
  const visited = new Set();
  const stack = new Set();
  const cycles = [];
  function dfs(node, path) {
    visited.add(node);
    stack.add(node);
    for (const next of adj.get(node) || []) {
      if (!visited.has(next)) dfs(next, [...path, next]);
      else if (stack.has(next)) cycles.push([...path.slice(path.indexOf(next)), next]);
    }
    stack.delete(node);
  }
  for (const n of adj.keys()) {
    if (!visited.has(n)) dfs(n, [n]);
  }
  return cycles;
}

function run() {
  const t0 = Date.now();
  const walkState = { files: [], excluded: [], unindexed: [], totalDiscovered: 0 };
  walkRepo(ROOT, walkState);
  walkState.files.sort((a, b) => a.rel.localeCompare(b.rel));

  const prevCache = existsSync(CACHE_PATH) ? JSON.parse(readFileSync(CACHE_PATH, 'utf8')) : { entries: {} };

  if (MODE === 'check') {
    const stale = [];
    const missing = [];
    const currentSet = new Set(walkState.files.map(f => f.rel));
    for (const f of walkState.files) {
      const hash = sha256(readFileSync(f.full));
      if (!prevCache.entries[f.rel] || prevCache.entries[f.rel].hash !== hash) stale.push(f.rel);
    }
    for (const oldPath of Object.keys(prevCache.entries)) {
      if (!currentSet.has(oldPath)) missing.push(oldPath);
    }
    const requiredIndexes = ['files.json', 'symbols.json', 'dependencies.json', 'modules.json', 'apis.json', 'database.json', 'tests.json', 'graph.json', 'tree-index.json', 'tree-graph.json', 'ai-assistant-context.json'];
    const missingArtifacts = requiredIndexes.filter(n => !existsSync(join(INDEX_DIR, n)));

    if (stale.length || missing.length || missingArtifacts.length) {
      console.error(`INDEX CHECK FAILED: stale=${stale.length}, deleted=${missing.length}, missing_artifacts=${missingArtifacts.length}`);
      if (stale.length) console.error('  Stale sample:', stale.slice(0, 10).join(', '));
      console.error('  Run `npm run index:build` to refresh.');
      process.exit(1);
    }
    console.log(`INDEX CHECK PASS: ${walkState.files.length} indexed source files are fresh and synchronized.`);
    return;
  }

  let cacheHits = 0;
  let reparsed = 0;
  const parsingFailures = [];
  const nextCache = { schema_version: SCHEMA_VERSION, entries: {} };

  const parsedEntries = [];
  for (const f of walkState.files) {
    const buf = readFileSync(f.full);
    const hash = sha256(buf);
    const language = detectLanguage(f.rel);

    if (MODE === 'incremental' && prevCache.entries[f.rel]?.hash === hash) {
      cacheHits++;
      nextCache.entries[f.rel] = prevCache.entries[f.rel];
      parsedEntries.push(prevCache.entries[f.rel]);
      continue;
    }

    reparsed++;
    const content = buf.toString('utf8');
    const lines = content.split('\n').length;
    const layer = classifyLayer(f.rel);
    let parsed;
    try {
      if (layer === 'design-reference') {
        parsed = parseGenericFile(f.rel, content, language);
      } else if (language === 'typescript' || language === 'javascript') {
        parsed = parseTypeScriptFile(f.rel, content);
      } else if (language === 'rust') {
        parsed = parseRustFile(f.rel, content);
      } else if (language === 'html') {
        parsed = parseHtmlFile(f.rel, content);
      } else {
        parsed = parseGenericFile(f.rel, content, language);
      }
    } catch (err) {
      parsingFailures.push({ file: f.rel, error: String(err?.message || err) });
      parsed = { symbols: [], imports: [], exports: [], dynamic_deps: [], test_suites: [], test_cases: [], firestore_collections: [], external_apis: [] };
    }

    const entry = {
      path: f.rel,
      name: f.rel.split('/').pop(),
      directory: dirname(f.rel) === '.' ? '.' : dirname(f.rel),
      extension: extname(f.rel),
      language,
      module: classifyModule(f.rel),
      layer,
      size_bytes: f.size,
      lines,
      hash,
      status: 'indexed',
      exports: parsed.exports || [],
      symbols: parsed.symbols || [],
      imports: parsed.imports || [],
      dynamic_deps: parsed.dynamic_deps || [],
      wasm_exports: parsed.wasm_exports || [],
      test_suites: parsed.test_suites || [],
      test_cases: parsed.test_cases || [],
      firestore_collections: parsed.firestore_collections || [],
      external_apis: parsed.external_apis || []
    };
    nextCache.entries[f.rel] = entry;
    parsedEntries.push(entry);
  }

  const fileSet = new Set(parsedEntries.map(e => e.path));
  const byLanguage = {};
  const allSymbols = [];
  const staticEdges = [];
  const dynamicEdges = [];
  const adj = new Map();
  const fanIn = new Map();
  const modEdgeCounts = new Map();
  const boundaryViolations = [];
  const moduleMap = new Map();
  const wasmExports = [];
  const firestoreMethods = [];
  const externalCalls = [];
  const collectionRefs = new Map();
  const domainModels = [];
  const testFiles = [];
  const testedModules = new Set();

  for (const e of parsedEntries) {
    byLanguage[e.language] = (byLanguage[e.language] || 0) + 1;
    for (const s of e.symbols) {
      allSymbols.push({ ...s, module: e.module });
      if (e.path === 'src/app/core/database/db.service.ts' && s.type === 'method') {
        firestoreMethods.push({ symbol: s.symbol, file: e.path, start_line: s.start_line });
      }
      if (e.module === 'models' && (s.type === 'interface' || s.type === 'type')) {
        domainModels.push({ symbol: s.symbol, file: e.path, start_line: s.start_line, end_line: s.end_line });
      }
    }
    for (const w of e.wasm_exports || []) wasmExports.push(w);
    for (const c of e.external_apis || []) externalCalls.push({ file: e.path, ...c });
    for (const col of e.firestore_collections || []) {
      if (!collectionRefs.has(col)) collectionRefs.set(col, new Set());
      collectionRefs.get(col).add(e.path);
    }

    if (!moduleMap.has(e.module)) {
      moduleMap.set(e.module, { name: e.module, file_count: 0, files: [], services: [], components: [], logic_files: [], test_files: [] });
    }
    const modRec = moduleMap.get(e.module);
    modRec.file_count++;
    modRec.files.push(e.path);
    if (e.layer === 'service') modRec.services.push(e.path);
    if (e.layer === 'ui-component' || e.layer === 'ui-modal') modRec.components.push(e.path);
    if (e.layer === 'business-logic' || e.layer === 'utility') modRec.logic_files.push(e.path);
    if (e.layer === 'test') modRec.test_files.push(e.path);

    const deps = [];
    for (const imp of e.imports) {
      const target = resolveImportPath(e.path, imp.specifier, fileSet);
      if (target) {
        deps.push(target);
        staticEdges.push({ from: e.path, to: target, kind: 'confirmed_static', is_type_only: imp.is_type_only });
        fanIn.set(target, (fanIn.get(target) || 0) + 1);
        const toMod = classifyModule(target);
        const key = `${e.module}::${toMod}`;
        modEdgeCounts.set(key, (modEdgeCounts.get(key) || 0) + 1);

        if (e.path.startsWith('src/app/models/') && (target.startsWith('src/app/core/') || target.startsWith('src/app/features/') || target === 'src/app/app.ts')) {
          boundaryViolations.push({ from: e.path, to: target, rule: 'models cannot import core/features/app' });
        } else if (e.path.startsWith('src/app/core/') && (target.startsWith('src/app/features/') || target === 'src/app/app.ts')) {
          boundaryViolations.push({ from: e.path, to: target, rule: 'core cannot import features/app' });
        } else if (e.path.startsWith('src/app/features/') && target === 'src/app/app.ts') {
          boundaryViolations.push({ from: e.path, to: target, rule: 'features cannot import app.ts' });
        }
      }
    }
    adj.set(e.path, deps);
    for (const dyn of e.dynamic_deps || []) {
      dynamicEdges.push({ from: e.path, to: dyn.specifier, kind: 'runtime_dynamic' });
    }

    if (e.layer === 'test') {
      const modsTested = [...new Set(deps.map(d => classifyModule(d)))];
      for (const m of modsTested) testedModules.add(m);
      if (e.language === 'rust') testedModules.add(e.module);
      testFiles.push({
        file: e.path,
        framework: e.language === 'rust' ? 'cargo test' : 'node:test',
        suites: e.test_suites,
        cases: e.test_cases,
        tested_files: deps,
        tested_modules: modsTested.length ? modsTested : e.language === 'rust' ? [e.module] : []
      });
    }
  }

  const circularDeps = detectCycles(adj);
  const moduleEdges = [...modEdgeCounts.entries()]
    .map(([k, count]) => {
      const [from, to] = k.split('::');
      return { from, to, count };
    })
    .sort((a, b) => b.count - a.count);

  const highCoupling = [...fanIn.entries()]
    .map(([file, fan_in]) => ({ file, fan_in }))
    .sort((a, b) => b.fan_in - a.fan_in);

  const allFeatureAndCoreMods = [...moduleMap.keys()].filter(
    m => m.startsWith('features/') || m.startsWith('core/') || m.startsWith('rust/')
  );
  const untestedModules = allFeatureAndCoreMods.filter(m => !testedModules.has(m)).sort();

  const meta = {
    schema_version: SCHEMA_VERSION,
    indexer_version: INDEXER_VERSION,
    generated_at: new Date().toISOString(),
    git_commit: getGitCommit(),
    mode: MODE,
    duration_ms: Date.now() - t0,
    cache_hits: cacheHits,
    reparsed_files: reparsed,
    analysis_status: parsingFailures.length === 0 ? 'complete' : 'partial'
  };

  const filesIndex = {
    meta,
    summary: {
      total_discovered: walkState.totalDiscovered,
      total_indexed: parsedEntries.length,
      total_excluded: walkState.excluded.length,
      total_unindexed: walkState.unindexed.length,
      by_language: byLanguage
    },
    files: parsedEntries.map(e => ({
      path: e.path,
      name: e.name,
      directory: e.directory,
      language: e.language,
      module: e.module,
      layer: e.layer,
      lines: e.lines,
      size_bytes: e.size_bytes,
      hash: e.hash,
      exports: e.exports,
      symbol_count: e.symbols.length,
      dependencies: adj.get(e.path) || []
    })),
    excluded: walkState.excluded,
    unindexed: walkState.unindexed
  };

  const symbolsIndex = {
    meta,
    summary: { total_symbols: allSymbols.length },
    symbols: allSymbols
  };

  const dependenciesIndex = {
    meta,
    summary: {
      confirmed_static_edges: staticEdges.length,
      runtime_dynamic_edges: dynamicEdges.length,
      circular_dependencies: circularDeps.length,
      boundary_violations: boundaryViolations.length
    },
    module_edges: moduleEdges,
    static_edges: staticEdges,
    dynamic_edges: dynamicEdges,
    circular_dependencies: circularDeps,
    boundary_violations: boundaryViolations,
    high_coupling: highCoupling.slice(0, 30)
  };

  const modulesIndex = {
    meta,
    modules: [...moduleMap.values()].sort((a, b) => a.name.localeCompare(b.name))
  };

  const apisIndex = {
    meta,
    architecture_note: 'Client-side Angular SPA with Firebase Cloud Firestore and local Rust/WASM engine; no custom HTTP backend server.',
    wasm_exports: wasmExports,
    firestore_methods: firestoreMethods,
    external_calls: externalCalls
  };

  const databaseIndex = {
    meta,
    database_technology: 'Firebase Cloud Firestore (NoSQL document store)',
    provenance_note: 'No InvenTree tables or upstream InvenTree components exist in this repository.',
    collections: [...collectionRefs.entries()]
      .map(([name, refs]) => ({ name, referenced_in: [...refs].sort() }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    models: domainModels
  };

  const testsIndex = {
    meta,
    summary: {
      total_test_files: testFiles.length,
      total_test_cases: testFiles.reduce((s, t) => s + t.cases.length, 0)
    },
    tested_modules: [...testedModules].sort(),
    untested_modules: untestedModules,
    test_files: testFiles
  };

  const graphIndex = {
    meta,
    nodes: [...moduleMap.values()].map(m => ({ id: m.name, file_count: m.file_count })),
    edges: moduleEdges
  };

  const health = {
    status: parsingFailures.length === 0 && circularDeps.length === 0 && boundaryViolations.length === 0 ? 'HEALTHY' : 'DEGRADED',
    stale_files: [],
    missing_files: [],
    parsing_failures: parsingFailures,
    unindexed_files: walkState.unindexed
  };

  mkdirSync(INDEX_DIR, { recursive: true });
  writeFileSync(join(INDEX_DIR, 'files.json'), JSON.stringify(filesIndex, null, 2));
  writeFileSync(join(INDEX_DIR, 'symbols.json'), JSON.stringify(symbolsIndex, null, 2));
  writeFileSync(join(INDEX_DIR, 'dependencies.json'), JSON.stringify(dependenciesIndex, null, 2));
  writeFileSync(join(INDEX_DIR, 'modules.json'), JSON.stringify(modulesIndex, null, 2));
  writeFileSync(join(INDEX_DIR, 'apis.json'), JSON.stringify(apisIndex, null, 2));
  writeFileSync(join(INDEX_DIR, 'database.json'), JSON.stringify(databaseIndex, null, 2));
  writeFileSync(join(INDEX_DIR, 'tests.json'), JSON.stringify(testsIndex, null, 2));
  writeFileSync(join(INDEX_DIR, 'graph.json'), JSON.stringify(graphIndex, null, 2));
  writeFileSync(CACHE_PATH, JSON.stringify(nextCache));

  const payload = { meta, files: filesIndex, symbols: symbolsIndex, dependencies: dependenciesIndex, modules: modulesIndex, apis: apisIndex, database: databaseIndex, tests: testsIndex, health };
  const graphPaths = generateAllGraphs(OUT_DIR, payload);
  generateAllDocs(OUT_DIR, payload, graphPaths);
  generateTreeIndexAndGraph(ROOT, OUT_DIR, payload);

  console.log(`=== CODEBASE INDEXING COMPLETE (${MODE}) ===`);
  console.log(`Discovered : ${walkState.totalDiscovered} | Indexed: ${parsedEntries.length} | Excluded: ${walkState.excluded.length} | Unindexed: ${walkState.unindexed.length}`);
  console.log(`Cache hits : ${cacheHits} | Re-parsed: ${reparsed} | Symbols: ${allSymbols.length} | Static edges: ${staticEdges.length}`);
  console.log(`Graphs     : ${graphPaths.length} | Health: ${health.status} | Duration: ${meta.duration_ms}ms`);
}

run();
