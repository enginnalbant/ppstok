#!/usr/bin/env node
/**
 * Governance & Compatibility Test Suite (Tests A - G).
 * Verifies index-first lookup, new-module indexing, cross-module impact,
 * Rust/WASM sync, DB catalog lookup, doc-only safety, and stale-index detection + repair.
 */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const run = cmd => execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

console.log('=== AI GOVERNANCE & COMPATIBILITY TEST SUITE (A-G) ===');

// Test A: Small bug fix (symbol lookup with exact line range + file lookup)
const outA = run('node scripts/indexer/query.mjs symbol computeEnrichedStocks');
assert.match(outA, /stock-enrichment\.utils\.ts:L\d+-L\d+/, 'Test A failed: symbol location not found');
console.log('PASS [Test A]: Small bug fix symbol lookup & exact line range verified.');

// Test B: New module creation -> incremental index -> lookup -> cleanup -> incremental index
const tempFile = resolve(ROOT, 'src/app/core/domain/governance-probe.utils.ts');
try {
  writeFileSync(tempFile, 'export function governanceProbeHelper(x: number): number {\n  return x + 1;\n}\n');
  // Test G (part 1): Stale index detection MUST fail before refresh
  let staleDetected = false;
  try {
    run('node scripts/indexer/index.mjs --check');
  } catch {
    staleDetected = true;
  }
  assert.equal(staleDetected, true, 'Test G failed: stale index was not detected');
  console.log('PASS [Test G - Detect]: Stale index detected immediately by `index:check`.');

  // Refresh incrementally & verify new symbol is indexed
  const buildOut = run('node scripts/indexer/index.mjs');
  assert.match(buildOut, /Re-parsed: 1/, 'Test B failed: incremental build did not re-parse exactly 1 new file');
  const symB = run('node scripts/indexer/query.mjs symbol governanceProbeHelper');
  assert.match(symB, /governance-probe\.utils\.ts:L1-L3/, 'Test B failed: new symbol not indexed');
  console.log('PASS [Test B]: New module creation indexed incrementally (1 file re-parsed).');
} finally {
  if (existsSync(tempFile)) rmSync(tempFile);
  run('node scripts/indexer/index.mjs');
}
const checkG = run('node scripts/indexer/index.mjs --check');
assert.match(checkG, /INDEX CHECK PASS/, 'Test G failed: index did not pass after repair');
console.log('PASS [Test G - Repair]: Stale index repaired and verified clean.');

// Test C: Cross-module change impact analysis
const outC = run('node scripts/indexer/query.mjs impact app-store.service.ts');
assert.match(outC, /Affected dependents \(\d+\):/, 'Test C failed: cross-module dependents missing');
console.log('PASS [Test C]: Cross-module impact analysis identified dependents.');

// Test D: Rust modification & WASM FFI lookup
const outD = run('node scripts/indexer/query.mjs api wasm_');
assert.match(outD, /WASM Exports \(\d+\):/, 'Test D failed: Rust WASM exports not indexed');
console.log('PASS [Test D]: Rust crate & WASM FFI exports indexed and searchable.');

// Test E: Database model & collection lookup
const outE = run('node scripts/indexer/query.mjs db stoklar');
assert.match(outE, /Collections \(\d+\):/, 'Test E failed: Firestore collections missing');
console.log('PASS [Test E]: Database collections & models indexed and searchable.');

// Test F: Documentation-only governance & platform adapters present
for (const adapter of [
  'AGENTS.md',
  'AI_WORKFLOW.md',
  'AI_CHANGE_PROTOCOL.md',
  'AI_INDEX_POLICY.md',
  'CLAUDE.md',
  'GEMINI.md',
  '.github/copilot-instructions.md',
  '.cursor/rules/ai-governance.mdc',
  '.kiro/steering/ai-governance.md',
  'docs/codebase/AI_BOOTSTRAP_PROMPT.md'
]) {
  assert.equal(existsSync(resolve(ROOT, adapter)), true, `Test F failed: missing ${adapter}`);
}
console.log('PASS [Test F]: All central governance files & platform adapters verified.');

console.log('\nALL 7 GOVERNANCE TESTS (A-G) PASSED.');
