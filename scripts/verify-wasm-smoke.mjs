import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execSync } from 'node:child_process';

const wasmPath = resolve('src/assets/wasm/siparis_engine.wasm');
if (!existsSync(wasmPath)) {
  console.error(`WASM SMOKE FAILED: Missing compiled binary at ${wasmPath}. Run "bun run build:wasm" first.`);
  process.exit(1);
}

const bytes = readFileSync(wasmPath);
const sha256 = createHash('sha256').update(bytes).digest('hex');
let commitSha = 'unknown';
try {
  commitSha = execSync('git rev-parse --short HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
} catch {
  // Non-git workspace snapshot
}

const { instance } = await WebAssembly.instantiate(bytes, {});
const exports = instance.exports;

const usd = exports.wasm_convert_to_try(10, 1);
const eur = exports.wasm_convert_to_try(10, 2);
const unknownCur = exports.wasm_convert_to_try(10, 99);
if (usd !== 340 || eur !== 370 || !Number.isNaN(unknownCur)) {
  console.error(`WASM SMOKE FAILED: Unexpected currency outputs usd=${usd}, eur=${eur}, unknown=${unknownCur}`);
  process.exit(1);
}

const net = exports.wasm_compute_item_net_payable(10, 200, 10, 20, 0, 5, 10);
if (Math.abs(net - 1980) > 1e-6) {
  console.error(`WASM SMOKE FAILED: Unexpected net payable output net=${net} (expected 1980)`);
  process.exit(1);
}

const encoder = new TextEncoder();
function parseViaWasm(str, fallback) {
  const buf = encoder.encode(str);
  const ptr = exports.wasm_alloc(buf.length || 1);
  try {
    new Uint8Array(exports.memory.buffer, ptr, buf.length).set(buf);
    return exports.wasm_parse_safe_number(ptr, buf.length, fallback);
  } finally {
    exports.wasm_dealloc(ptr, buf.length || 1);
  }
}

const trNum = parseViaWasm('1.250,50', -1);
const enNum = parseViaWasm('1,234.56', -1);
const ambNum = parseViaWasm('1,234', -1);
if (trNum !== 1250.5 || enNum !== 1234.56 || ambNum !== -1) {
  console.error(`WASM SMOKE FAILED: Number parsing mismatch tr=${trNum}, en=${enNum}, amb=${ambNum}`);
  process.exit(1);
}

console.log(
  JSON.stringify({
    status: 'WASM_SMOKE_PASS',
    commit: commitSha,
    wasmBytes: bytes.byteLength,
    wasmSha256: sha256
  })
);
