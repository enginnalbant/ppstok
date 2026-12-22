#!/usr/bin/env node
/**
 * Wave 1 / G-04 Read-Only Stock Write-Path Auditor.
 * Inventories all `stokHareketleri` write operations in `src/app/` and verifies
 * that every writer belongs to an explicitly allowlisted command/service module.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const APP_DIR = join(ROOT, 'src/app');

const ALLOWED_WRITERS = new Set([
  'src/app/core/database/db.service.ts',
  'src/app/core/aisrp/sessions/atomic-quick-receipt.utils.ts',
  'src/app/features/inventory/engines/stock-receipt-planner.utils.ts',
  'src/app/features/inventory/services/inventory-engine.service.ts',
  'src/app/features/inventory/services/stock-wizard.service.ts',
  'src/app/features/inventory/services/stock-movements.service.ts',
  'src/app/features/fason/services/fason.service.ts',
  'src/app/features/orders/services/order-delivery.service.ts'
]);

const WRITE_PATTERNS = [
  /colName:\s*['"]stokHareketleri['"]/,
  /saveDocument\(['"]stokHareketleri['"]/,
  /batchWriteChunks\(['"]stokHareketleri['"]/,
  /deleteDocument\(['"]stokHareketleri['"]/
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (full.endsWith('.ts') && !full.endsWith('.spec.ts')) out.push(full);
  }
  return out;
}

const hits = [];
const unauthorized = [];

for (const file of walk(APP_DIR)) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (WRITE_PATTERNS.some(re => re.test(line))) {
      hits.push({ file: rel, line: idx + 1, allowed: ALLOWED_WRITERS.has(rel), snippet: line.trim().slice(0, 100) });
      if (!ALLOWED_WRITERS.has(rel)) unauthorized.push(`${rel}:${idx + 1}`);
    }
  });
}

console.log('=== STOCK WRITE-PATH AUDIT (G-04 / stokHareketleri) ===');
console.log(`Total write sites : ${hits.length}`);
console.log(`Allowlisted files : ${new Set(hits.filter(h => h.allowed).map(h => h.file)).size}/${ALLOWED_WRITERS.size}`);
for (const h of hits) {
  console.log(`  [${h.allowed ? 'ALLOWED' : 'UNAPPROVED'}] ${h.file}:${h.line} -> ${h.snippet}`);
}

if (unauthorized.length > 0) {
  console.error(`\nFAIL: ${unauthorized.length} unauthorized stokHareketleri write site(s): ${unauthorized.join(', ')}`);
  process.exit(1);
}
console.log('\nPASS: Zero unauthorized legacy stokHareketleri write sites detected.');
