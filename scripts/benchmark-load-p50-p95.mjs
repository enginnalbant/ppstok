#!/usr/bin/env node
/**
 * Repeatable 1k / 10k / 50k row p50 / p95 / p99 load benchmark
 * across TypeScript reconciliation logic and Rust/WASM linear-memory kernels.
 */
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';

const wasmBytes = readFileSync(resolve('src/assets/wasm/siparis_engine.wasm'));
const { instance } = await WebAssembly.instantiate(wasmBytes, {});
const wasm = instance.exports;

const VOLUMES = [1_000, 10_000, 50_000];
const RUNS = 25;

function percentile(sorted, p) {
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function measure(fn) {
  const samples = [];
  fn(); // warmup
  for (let i = 0; i < RUNS; i++) {
    const t0 = performance.now();
    fn();
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);
  return { p50: percentile(samples, 50), p95: percentile(samples, 95), p99: percentile(samples, 99) };
}

console.log('=== PPSTOK 1k / 10k / 50k p50 / p95 / p99 LOAD BENCHMARK ===');
const results = [];

for (const N of VOLUMES) {
  const qtys = new Float64Array(N);
  const prices = new Float64Array(N);
  const amounts = new Float64Array(N);
  const dirs = new Uint8Array(N);
  const packedReorder = new Float64Array(N * 5);
  const ledgerRows = [];
  const balances = new Map();

  for (let i = 0; i < N; i++) {
    const q = (i % 50) + 1;
    qtys[i] = q;
    prices[i] = ((i % 200) + 10) * 1.25;
    amounts[i] = ((i % 500) + 1) * 12.5;
    dirs[i] = i % 3 === 0 ? 1 : 0;
    const o = i * 5;
    packedReorder[o] = i % 25;
    packedReorder[o + 1] = 20;
    packedReorder[o + 2] = i % 4;
    packedReorder[o + 3] = i % 3;
    packedReorder[o + 4] = i % 5;
    const key = `SKU-${i}`;
    ledgerRows.push({ key, delta: q });
    balances.set(key, q);
  }

  // 1. WASM Inventory Valuation
  const qPtr = wasm.wasm_alloc(N * 8);
  const pPtr = wasm.wasm_alloc(N * 8);
  new Float64Array(wasm.memory.buffer, qPtr, N).set(qtys);
  new Float64Array(wasm.memory.buffer, pPtr, N).set(prices);
  const val = measure(() => wasm.wasm_inventory_valuation(qPtr, pPtr, N));
  wasm.wasm_dealloc(qPtr, N * 8);
  wasm.wasm_dealloc(pPtr, N * 8);

  // 2. WASM Auto-Reorder Batch
  const rInPtr = wasm.wasm_alloc(N * 5 * 8);
  const rOutPtr = wasm.wasm_alloc(N * 2 * 8);
  new Float64Array(wasm.memory.buffer, rInPtr, N * 5).set(packedReorder);
  const reo = measure(() => wasm.wasm_compute_auto_reorder_batch(rInPtr, N, rOutPtr));
  wasm.wasm_dealloc(rInPtr, N * 5 * 8);
  wasm.wasm_dealloc(rOutPtr, N * 2 * 8);

  // 3. WASM Cari Running Balances
  const aPtr = wasm.wasm_alloc(N * 8);
  const dPtr = wasm.wasm_alloc(N);
  const oPtr = wasm.wasm_alloc(N * 8);
  const sPtr = wasm.wasm_alloc(24);
  new Float64Array(wasm.memory.buffer, aPtr, N).set(amounts);
  new Uint8Array(wasm.memory.buffer, dPtr, N).set(dirs);
  const bal = measure(() => wasm.wasm_compute_running_balances(aPtr, dPtr, oPtr, sPtr, N));
  wasm.wasm_dealloc(aPtr, N * 8);
  wasm.wasm_dealloc(dPtr, N);
  wasm.wasm_dealloc(oPtr, N * 8);
  wasm.wasm_dealloc(sPtr, 24);

  // 4. TS Ledger-Balance Reconciliation Pass
  const rec = measure(() => {
    let drift = 0;
    const agg = new Map();
    for (let i = 0; i < ledgerRows.length; i++) {
      const r = ledgerRows[i];
      agg.set(r.key, (agg.get(r.key) ?? 0) + r.delta);
    }
    for (const [k, v] of agg.entries()) {
      if ((balances.get(k) ?? 0) !== v) drift++;
    }
    return drift;
  });

  const memMb = (process.memoryUsage().rss / (1024 * 1024)).toFixed(1);
  results.push({ N, val, reo, bal, rec, memMb });
  console.log(`\nVolume: ${N.toLocaleString('en-US')} rows | RSS=${memMb} MB`);
  console.log(`  WASM Valuation      : p50=${val.p50.toFixed(3)}ms p95=${val.p95.toFixed(3)}ms p99=${val.p99.toFixed(3)}ms`);
  console.log(`  WASM Auto-Reorder   : p50=${reo.p50.toFixed(3)}ms p95=${reo.p95.toFixed(3)}ms p99=${reo.p99.toFixed(3)}ms`);
  console.log(`  WASM Running Balance: p50=${bal.p50.toFixed(3)}ms p95=${bal.p95.toFixed(3)}ms p99=${bal.p99.toFixed(3)}ms`);
  console.log(`  TS Reconciliation   : p50=${rec.p50.toFixed(3)}ms p95=${rec.p95.toFixed(3)}ms p99=${rec.p99.toFixed(3)}ms`);
}
