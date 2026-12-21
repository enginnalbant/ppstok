import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';

function collectSpecFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      collectSpecFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.spec.ts')) {
      out.push(relative(process.cwd(), full).replace(/\\/g, '/'));
    }
  }
  return out;
}

const specs = collectSpecFiles(join(process.cwd(), 'src', 'app')).sort();
if (specs.length === 0) {
  console.error('CI ZERO-TEST GATE FAILED: No *.spec.ts files found under src/app.');
  process.exit(1);
}

const criticalDirs = [
  'src/app/core/domain/tests/',
  'src/app/core/wasm/',
  'src/app/core/outbox/',
  'src/app/features/inventory/tests/'
];
for (const prefix of criticalDirs) {
  if (!specs.some(s => s.startsWith(prefix))) {
    console.error(`CI COVERAGE GATE FAILED: Missing test suite in critical directory ${prefix}`);
    process.exit(1);
  }
}

console.log(`[test:ci] Discovered ${specs.length} spec files under src/app.`);
const result = spawnSync(
  process.execPath,
  ['--experimental-strip-types', '--import', './scripts/ts-resolve-hook.mjs', '--test', ...specs],
  { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }
);

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);

const testsMatch = result.stdout?.match(/^# tests (\d+)/m);
const passMatch = result.stdout?.match(/^# pass (\d+)/m);
const failMatch = result.stdout?.match(/^# fail (\d+)/m);
const executed = testsMatch ? Number(testsMatch[1]) : 0;
const passed = passMatch ? Number(passMatch[1]) : 0;
const failed = failMatch ? Number(failMatch[1]) : 0;

if (executed === 0) {
  console.error('CI ZERO-TEST GATE FAILED: Node test runner reported 0 executed tests.');
  process.exit(1);
}

console.log(`[test:ci] Summary: executed=${executed} pass=${passed} fail=${failed}`);
process.exit(result.status ?? (failed > 0 ? 1 : 0));
