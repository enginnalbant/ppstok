#!/usr/bin/env node
/**
 * Permanent Architecture & File-Size Enforcement Gate.
 * Checks effective code lines (excluding blank lines & single-line comments),
 * circular imports across TypeScript modules, and reports modular compliance.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve, dirname } from 'node:path';

const LIMITS = {
  ui: { label: 'UI Component', target: 100, max: 150 },
  service: { label: 'Service', target: 150, max: 200 },
  logic: { label: 'Business Logic', target: 150, max: 200 },
  util: { label: 'Utility', target: 100, max: 150 },
  db: { label: 'Database Module', target: 150, max: 200 },
  model: { label: 'Model', target: 100, max: 150 },
  rust: { label: 'Rust Module', target: 150, max: 200 },
  test: { label: 'Test', target: 200, max: 250 }
};

const LEGACY_TRACKED = new Set();

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === 'target' || entry === '.angular') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (['.ts', '.html', '.css', '.rs'].includes(extname(full))) out.push(full);
  }
  return out;
}

function classify(relPath) {
  if (
    relPath.endsWith('.spec.ts') ||
    relPath.endsWith('/tests.rs') ||
    relPath.endsWith('/tests_core.rs') ||
    relPath.endsWith('/tests_extended.rs')
  ) {
    return LIMITS.test;
  }
  if (relPath.endsWith('.rs')) return LIMITS.rust;
  if (relPath.includes('/database/')) return LIMITS.db;
  if (relPath.includes('/models/')) return LIMITS.model;
  if (relPath.endsWith('.service.ts')) return LIMITS.service;
  if (relPath.includes('/domain/')) return LIMITS.logic;
  if (relPath.endsWith('.utils.ts') || relPath.includes('/wasm/')) return LIMITS.util;
  return LIMITS.ui;
}

function countEffectiveLines(content) {
  return content
    .split('\n')
    .map(l => l.trim())
    .filter(l => l.length > 0 && !l.startsWith('//') && !l.startsWith('/*') && !l.startsWith('*') && !l.startsWith('<!--'))
    .length;
}

function buildImportGraph(tsFiles) {
  const graph = new Map();
  const fileSet = new Set(tsFiles.map(f => resolve(f)));

  for (const file of tsFiles) {
    const abs = resolve(file);
    const content = readFileSync(abs, 'utf8');
    const deps = [];
    for (const m of content.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      const base = resolve(dirname(abs), m[1]);
      for (const cand of [base, `${base}.ts`, join(base, 'index.ts')]) {
        if (fileSet.has(cand)) {
          deps.push(cand);
          break;
        }
      }
    }
    graph.set(abs, deps);
  }
  return graph;
}

function detectCircularDeps(graph) {
  const visited = new Set();
  const stack = new Set();
  const cycles = [];

  function dfs(node, path) {
    visited.add(node);
    stack.add(node);
    for (const next of graph.get(node) || []) {
      if (!visited.has(next)) {
        dfs(next, [...path, next]);
      } else if (stack.has(next)) {
        cycles.push([...path.slice(path.indexOf(next)), next].map(p => relative(process.cwd(), p)));
      }
    }
    stack.delete(node);
  }

  for (const node of graph.keys()) {
    if (!visited.has(node)) dfs(node, [node]);
  }
  return cycles;
}

const LAYER_RULES = [
  {
    name: 'models must not import core, features, or app.ts',
    matchSource: rel => rel.startsWith('src/app/models/'),
    isForbidden: target =>
      target.startsWith('src/app/core/') || target.startsWith('src/app/features/') || target === 'src/app/app.ts'
  },
  {
    name: 'core must not import features or app.ts',
    matchSource: rel => rel.startsWith('src/app/core/'),
    isForbidden: target => target.startsWith('src/app/features/') || target === 'src/app/app.ts'
  },
  {
    name: 'features must not import app.ts',
    matchSource: rel => rel.startsWith('src/app/features/'),
    isForbidden: target => target === 'src/app/app.ts'
  }
];

function detectBoundaryViolations(graph) {
  const violations = [];
  for (const [fromAbs, deps] of graph.entries()) {
    const fromRel = relative(process.cwd(), fromAbs).replace(/\\/g, '/');
    for (const rule of LAYER_RULES) {
      if (!rule.matchSource(fromRel)) continue;
      for (const toAbs of deps) {
        const toRel = relative(process.cwd(), toAbs).replace(/\\/g, '/');
        if (rule.isForbidden(toRel)) {
          violations.push({ from: fromRel, to: toRel, rule: rule.name });
        }
      }
    }
  }
  return violations;
}

const COMPONENT_FORBIDDEN_WRITE_PATTERNS = [
  /\bdb\.(?:saveStok|saveStoklar|saveStokHareketi|saveStokHareketleri|deleteStok|commitAtomic)\s*\(/,
  /\binvDb\.(?:saveStockItem|appendLedger|commitAtomic|executeReceiptTx)\s*\(/
];

const MAL_KABUL_FORBIDDEN_BYPASS_PATTERNS = [
  /\bdb\.commitAtomic\s*\(/,
  /colName:\s*['"]stokHareketleri['"]/
];

function detectForbiddenDirectWrites(tsFiles) {
  const violations = [];
  for (const file of tsFiles) {
    const rel = relative(process.cwd(), file).replace(/\\/g, '/');
    if (rel.endsWith('.spec.ts')) continue;
    const content = readFileSync(file, 'utf8');
    if (rel.startsWith('src/app/features/') && rel.endsWith('.component.ts')) {
      for (const pat of COMPONENT_FORBIDDEN_WRITE_PATTERNS) {
        if (pat.test(content)) {
          violations.push({ file: rel, rule: `UI components must not invoke direct stock/ledger DB writers (${pat})` });
        }
      }
    }
    if (rel.startsWith('src/app/features/mal-kabul/services/')) {
      for (const pat of MAL_KABUL_FORBIDDEN_BYPASS_PATTERNS) {
        if (pat.test(content)) {
          violations.push({ file: rel, rule: `mal-kabul services must route stock writes through StockReceiptCommandService (${pat})` });
        }
      }
    }
  }
  return violations;
}

const files = [
  ...walk(resolve('src')),
  ...(statSync(resolve('rust')).isDirectory() ? walk(resolve('rust')) : [])
];

const modularViolations = [];
const legacyViolations = [];
let modularLinesTotal = 0;
let modularCount = 0;

for (const file of files) {
  const rel = relative(process.cwd(), file);
  const lines = countEffectiveLines(readFileSync(file, 'utf8'));
  const rule = classify(rel);

  if (LEGACY_TRACKED.has(rel)) {
    legacyViolations.push({ rel, lines, max: rule.max, label: rule.label });
    continue;
  }

  modularLinesTotal += lines;
  modularCount++;
  if (lines > rule.max) {
    modularViolations.push({ rel, lines, max: rule.max, label: rule.label });
  }
}

const tsFiles = files.filter(f => f.endsWith('.ts'));
const importGraph = buildImportGraph(tsFiles);
const cycles = detectCircularDeps(importGraph);
const boundaryViolations = detectBoundaryViolations(importGraph);
const directWriteViolations = detectForbiddenDirectWrites(tsFiles);

console.log('=== ARCHITECTURE & FILE-SIZE AUDIT ===');
console.log(`Modular files checked : ${modularCount}`);
console.log(`Average modular size  : ${modularCount ? Math.round(modularLinesTotal / modularCount) : 0} effective lines`);
console.log(`Modular violations    : ${modularViolations.length}`);
console.log(`Circular dependencies : ${cycles.length}`);
console.log(`Boundary violations   : ${boundaryViolations.length}`);
console.log(`Direct-write bypasses : ${directWriteViolations.length}`);
console.log(`Legacy monolith debt  : ${legacyViolations.length} (${legacyViolations.map(v => `${v.rel}: ${v.lines}L`).join(', ')})`);

if (modularViolations.length > 0) {
  console.error('\nFAILED: Modular files exceeding absolute limits:');
  for (const v of modularViolations) {
    console.error(`  - ${v.rel} (${v.label}): ${v.lines} lines > max ${v.max}`);
  }
}

if (cycles.length > 0) {
  console.error('\nFAILED: Circular dependencies detected:');
  for (const c of cycles) console.error(`  - ${c.join(' -> ')}`);
}

if (boundaryViolations.length > 0) {
  console.error('\nFAILED: Architectural layer boundary violations detected:');
  for (const b of boundaryViolations) {
    console.error(`  - ${b.from} -> ${b.to} (${b.rule})`);
  }
}

if (directWriteViolations.length > 0) {
  console.error('\nFAILED: Forbidden direct stock/ledger write bypasses detected:');
  for (const d of directWriteViolations) {
    console.error(`  - ${d.file}: ${d.rule}`);
  }
}

if (modularViolations.length > 0 || cycles.length > 0 || boundaryViolations.length > 0 || directWriteViolations.length > 0) {
  process.exit(1);
}
console.log('\nPASS: All modular TS & Rust files comply with size limits, layer boundaries, direct-write gates, and have 0 circular dependencies.');
