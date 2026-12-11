#!/usr/bin/env node
/**
 * Reproducible JS vs Rust/WASM Benchmark Suite across 5 real ERP hot-path workloads.
 */
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';

const wasmBytes = readFileSync(resolve('src/assets/wasm/siparis_engine.wasm'));
const { instance } = await WebAssembly.instantiate(wasmBytes, {});
const wasm = instance.exports;
const encoder = new TextEncoder();

function bench(fn) {
  const t0 = performance.now();
  const res = fn();
  return { ms: performance.now() - t0, res };
}

console.log('=== RUST WASM vs JS BENCHMARK (5 ERP WORKLOADS) ===');

// 1. Inventory Valuation (20 x 100k SKUs)
{
  const N = 100_000;
  const qtys = new Float64Array(N);
  const prices = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    qtys[i] = (i % 50) + 1;
    prices[i] = ((i % 200) + 10) * 1.25;
  }
  const js = bench(() => {
    let total = 0;
    for (let r = 0; r < 20; r++) {
      total = 0;
      for (let i = 0; i < N; i++) total += qtys[i] * prices[i];
    }
    return total;
  });
  const byteLen = N * 8;
  const qPtr = wasm.wasm_alloc(byteLen);
  const pPtr = wasm.wasm_alloc(byteLen);
  new Float64Array(wasm.memory.buffer, qPtr, N).set(qtys);
  new Float64Array(wasm.memory.buffer, pPtr, N).set(prices);
  const rs = bench(() => {
    let total = 0;
    for (let r = 0; r < 20; r++) total = wasm.wasm_inventory_valuation(qPtr, pPtr, N);
    return total;
  });
  wasm.wasm_dealloc(qPtr, byteLen);
  wasm.wasm_dealloc(pPtr, byteLen);
  const parity = Math.abs(js.res - rs.res) < 1e-4;
  console.log(`1. Inventory Valuation (20x100k) : JS=${js.ms.toFixed(2)}ms | WASM=${rs.ms.toFixed(2)}ms | Speedup=${(js.ms / rs.ms).toFixed(2)}x | Parity=${parity}`);
}

// 2. Batch Order Financials (100k items)
{
  const N = 100_000;
  const packed = new Float64Array(N * 7);
  for (let i = 0; i < N; i++) {
    const o = i * 7;
    packed[o] = (i % 20) + 1;
    packed[o + 1] = 100 + (i % 50);
    packed[o + 2] = i % 15;
    packed[o + 3] = 20;
    packed[o + 4] = i % 2;
    packed[o + 5] = 5;
    packed[o + 6] = 10;
  }
  const js = bench(() => {
    let net = 0;
    for (let i = 0; i < N; i++) {
      const o = i * 7;
      const gross = packed[o] * packed[o + 1] * (1 - packed[o + 2] / 100);
      const vat = packed[o + 4] ? gross - gross / (1 + packed[o + 3] / 100) : gross * (packed[o + 3] / 100);
      const withVat = packed[o + 4] ? gross : gross + vat;
      net += withVat - vat * (packed[o + 5] / packed[o + 6]);
    }
    return net;
  });
  const inBytes = N * 7 * 8;
  const inPtr = wasm.wasm_alloc(inBytes);
  const outPtr = wasm.wasm_alloc(40);
  new Float64Array(wasm.memory.buffer, inPtr, N * 7).set(packed);
  const rs = bench(() => {
    wasm.wasm_compute_batch_financials(inPtr, N, outPtr);
    return new Float64Array(wasm.memory.buffer, outPtr, 5)[4];
  });
  wasm.wasm_dealloc(inPtr, inBytes);
  wasm.wasm_dealloc(outPtr, 40);
  const parity = Math.abs(js.res - rs.res) < 1e-3;
  console.log(`2. Batch Financials (100k items) : JS=${js.ms.toFixed(2)}ms | WASM=${rs.ms.toFixed(2)}ms | Speedup=${(js.ms / rs.ms).toFixed(2)}x | Parity=${parity}`);
}

// 3. Auto-Reorder Batch (50k SKUs)
{
  const N = 50_000;
  const packed = new Float64Array(N * 5);
  for (let i = 0; i < N; i++) {
    const o = i * 5;
    packed[o] = i % 25;
    packed[o + 1] = 20;
    packed[o + 2] = i % 4;
    packed[o + 3] = i % 3;
    packed[o + 4] = i % 5;
  }
  const js = bench(() => {
    let count = 0;
    for (let i = 0; i < N; i++) {
      const o = i * 5;
      const cov = packed[o] + packed[o + 2] + packed[o + 3] + packed[o + 4];
      if (cov < packed[o + 1]) count++;
    }
    return count;
  });
  const inPtr = wasm.wasm_alloc(N * 5 * 8);
  const outPtr = wasm.wasm_alloc(N * 2 * 8);
  new Float64Array(wasm.memory.buffer, inPtr, N * 5).set(packed);
  const rs = bench(() => wasm.wasm_compute_auto_reorder_batch(inPtr, N, outPtr));
  wasm.wasm_dealloc(inPtr, N * 5 * 8);
  wasm.wasm_dealloc(outPtr, N * 2 * 8);
  console.log(`3. Auto-Reorder Batch (50k SKUs) : JS=${js.ms.toFixed(2)}ms | WASM=${rs.ms.toFixed(2)}ms | Speedup=${(js.ms / rs.ms).toFixed(2)}x | Parity=${js.res === rs.res}`);
}

// 4. Cari Running Balances (50k ledger rows)
{
  const N = 50_000;
  const amounts = new Float64Array(N);
  const dirs = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    amounts[i] = ((i % 500) + 1) * 12.5;
    dirs[i] = i % 3 === 0 ? 1 : 0;
  }
  const jsOut = new Float64Array(N);
  const js = bench(() => {
    let run = 0;
    for (let i = 0; i < N; i++) {
      run += dirs[i] === 0 ? amounts[i] : -amounts[i];
      jsOut[i] = run;
    }
    return run;
  });
  const aPtr = wasm.wasm_alloc(N * 8);
  const dPtr = wasm.wasm_alloc(N);
  const oPtr = wasm.wasm_alloc(N * 8);
  const sPtr = wasm.wasm_alloc(24);
  new Float64Array(wasm.memory.buffer, aPtr, N).set(amounts);
  new Uint8Array(wasm.memory.buffer, dPtr, N).set(dirs);
  const rs = bench(() => {
    wasm.wasm_compute_running_balances(aPtr, dPtr, oPtr, sPtr, N);
    return new Float64Array(wasm.memory.buffer, sPtr, 3)[0];
  });
  wasm.wasm_dealloc(aPtr, N * 8);
  wasm.wasm_dealloc(dPtr, N);
  wasm.wasm_dealloc(oPtr, N * 8);
  wasm.wasm_dealloc(sPtr, 24);
  const parity = Math.abs(js.res - rs.res) < 1e-4;
  console.log(`4. Cari Running Balances (50k)   : JS=${js.ms.toFixed(2)}ms | WASM=${rs.ms.toFixed(2)}ms | Speedup=${(js.ms / rs.ms).toFixed(2)}x | Parity=${parity}`);
}

// 5. Turkish Search Scoring (20k records)
{
  const N = 20_000;
  const samples = ['İstanbul Çelik Profil', 'Şişli Fason Üretim', 'Bursa Gümrük Sevkiyat', 'İzmir Paslanmaz Boru'];
  const query = 'istanbul celik';
  const foldJs = s =>
    s.replace(/[Çç]/g, 'c').replace(/[Ğğ]/g, 'g').replace(/[İIıi]/g, 'i').replace(/[Öö]/g, 'o').replace(/[Şş]/g, 's').replace(/[Üü]/g, 'u').toLowerCase();
  const js = bench(() => {
    const q = foldJs(query);
    let sum = 0;
    for (let i = 0; i < N; i++) {
      const h = foldJs(samples[i & 3]);
      sum += h === q ? 100 : h.startsWith(q) ? 90 : h.includes(q) ? 75 : 0;
    }
    return sum;
  });
  const encodedSamples = samples.map(s => encoder.encode(s));
  const qBytes = encoder.encode(query);
  const hPtr = wasm.wasm_alloc(64);
  const qPtr = wasm.wasm_alloc(qBytes.length);
  new Uint8Array(wasm.memory.buffer, qPtr, qBytes.length).set(qBytes);
  const rs = bench(() => {
    let sum = 0;
    for (let i = 0; i < N; i++) {
      const hb = encodedSamples[i & 3];
      new Uint8Array(wasm.memory.buffer, hPtr, hb.length).set(hb);
      sum += wasm.wasm_score_turkish_match(hPtr, hb.length, qPtr, qBytes.length);
    }
    return sum;
  });
  wasm.wasm_dealloc(hPtr, 64);
  wasm.wasm_dealloc(qPtr, qBytes.length);
  console.log(`5. Turkish Search Score (20k)    : JS=${js.ms.toFixed(2)}ms | WASM=${rs.ms.toFixed(2)}ms | Speedup=${(js.ms / rs.ms).toFixed(2)}x | Parity=${js.res === rs.res}`);
}
