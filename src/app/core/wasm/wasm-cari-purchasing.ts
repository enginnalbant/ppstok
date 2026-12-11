import { getWasmExports } from './wasm-engine';
import type { WasmCariReportingResult, WasmVendorPortfolioResult } from './wasm-types';

export function wasmComputeCariReportingSummary(
  debits: number[],
  credits: number[],
  dueFlags: number[]
): WasmCariReportingResult | null {
  const wasm = getWasmExports();
  if (!wasm) return null;
  const len = Math.min(debits.length, credits.length, dueFlags.length);
  if (len === 0) {
    return { totalDebit: 0, totalCredit: 0, netBalance: 0, overdueCount: 0, upcomingCount: 0, overdueTotal: 0, upcomingTotal: 0 };
  }

  const f64Bytes = len * 8;
  const dPtr = wasm.wasm_alloc(f64Bytes);
  const cPtr = wasm.wasm_alloc(f64Bytes);
  const fPtr = wasm.wasm_alloc(len);
  const outPtr = wasm.wasm_alloc(56);
  if (!dPtr || !cPtr || !fPtr || !outPtr) return null;

  try {
    new Float64Array(wasm.memory.buffer, dPtr, len).set(debits.slice(0, len));
    new Float64Array(wasm.memory.buffer, cPtr, len).set(credits.slice(0, len));
    new Uint8Array(wasm.memory.buffer, fPtr, len).set(dueFlags.slice(0, len));
    if (wasm.wasm_compute_cari_reporting_summary(dPtr, cPtr, fPtr, len, outPtr) === 0) return null;
    const out = new Float64Array(wasm.memory.buffer, outPtr, 7);
    return {
      totalDebit: out[0], totalCredit: out[1], netBalance: out[2],
      overdueCount: Math.round(out[3]), upcomingCount: Math.round(out[4]),
      overdueTotal: out[5], upcomingTotal: out[6]
    };
  } finally {
    wasm.wasm_dealloc(dPtr, f64Bytes);
    wasm.wasm_dealloc(cPtr, f64Bytes);
    wasm.wasm_dealloc(fPtr, len);
    wasm.wasm_dealloc(outPtr, 56);
  }
}

export function wasmComputeVendorSummary(
  otifs: number[],
  delays: number[],
  spends: number[]
): WasmVendorPortfolioResult | null {
  const wasm = getWasmExports();
  if (!wasm) return null;
  const len = Math.min(otifs.length, delays.length, spends.length);
  const outPtr = wasm.wasm_alloc(48);
  if (!outPtr) return null;

  const f64Bytes = len * 8;
  const oPtr = len > 0 ? wasm.wasm_alloc(f64Bytes) : 0;
  const dPtr = len > 0 ? wasm.wasm_alloc(f64Bytes) : 0;
  const sPtr = len > 0 ? wasm.wasm_alloc(f64Bytes) : 0;
  if (len > 0 && (!oPtr || !dPtr || !sPtr)) {
    wasm.wasm_dealloc(outPtr, 48);
    return null;
  }

  try {
    if (len > 0) {
      new Float64Array(wasm.memory.buffer, oPtr, len).set(otifs.slice(0, len));
      new Float64Array(wasm.memory.buffer, dPtr, len).set(delays.slice(0, len));
      new Float64Array(wasm.memory.buffer, sPtr, len).set(spends.slice(0, len));
    }
    wasm.wasm_compute_vendor_summary(oPtr, dPtr, sPtr, len, outPtr);
    const out = new Float64Array(wasm.memory.buffer, outPtr, 6);
    return {
      totalCount: Math.round(out[0]), avgOtif: Math.round(out[1]), avgDelay: Math.round(out[2]),
      totalSpend: out[3], dependencyRatio: Math.round(out[4]), lowPerfCount: Math.round(out[5])
    };
  } finally {
    if (len > 0) {
      wasm.wasm_dealloc(oPtr, f64Bytes);
      wasm.wasm_dealloc(dPtr, f64Bytes);
      wasm.wasm_dealloc(sPtr, f64Bytes);
    }
    wasm.wasm_dealloc(outPtr, 48);
  }
}

export function wasmComputeAutoReorderBatch(packedSkus: number[]): { coverage: number[]; shortage: number[] } | null {
  const wasm = getWasmExports();
  const skuCount = Math.floor(packedSkus.length / 5);
  if (!wasm || skuCount === 0) return null;

  const inBytes = skuCount * 5 * 8;
  const outBytes = skuCount * 2 * 8;
  const inPtr = wasm.wasm_alloc(inBytes);
  const outPtr = wasm.wasm_alloc(outBytes);
  if (!inPtr || !outPtr) return null;

  try {
    new Float64Array(wasm.memory.buffer, inPtr, skuCount * 5).set(packedSkus.slice(0, skuCount * 5));
    wasm.wasm_compute_auto_reorder_batch(inPtr, skuCount, outPtr);
    const out = new Float64Array(wasm.memory.buffer, outPtr, skuCount * 2);
    const coverage = new Array<number>(skuCount);
    const shortage = new Array<number>(skuCount);
    for (let i = 0; i < skuCount; i++) {
      coverage[i] = out[i * 2];
      shortage[i] = out[i * 2 + 1];
    }
    return { coverage, shortage };
  } finally {
    wasm.wasm_dealloc(inPtr, inBytes);
    wasm.wasm_dealloc(outPtr, outBytes);
  }
}

export function wasmSelectBestSingleSupplier(
  quantities: number[],
  fallbackPrices: number[],
  priceMatrix: number[],
  supplierCount: number
): number | null {
  const wasm = getWasmExports();
  const itemCount = Math.min(quantities.length, fallbackPrices.length);
  if (!wasm || itemCount === 0 || supplierCount === 0) return null;

  const itemBytes = itemCount * 8;
  const matBytes = supplierCount * itemCount * 8;
  const qPtr = wasm.wasm_alloc(itemBytes);
  const fbPtr = wasm.wasm_alloc(itemBytes);
  const matPtr = wasm.wasm_alloc(matBytes);
  if (!qPtr || !fbPtr || !matPtr) return null;

  try {
    new Float64Array(wasm.memory.buffer, qPtr, itemCount).set(quantities.slice(0, itemCount));
    new Float64Array(wasm.memory.buffer, fbPtr, itemCount).set(fallbackPrices.slice(0, itemCount));
    new Float64Array(wasm.memory.buffer, matPtr, supplierCount * itemCount).set(
      priceMatrix.slice(0, supplierCount * itemCount)
    );
    const idx = wasm.wasm_select_best_single_supplier(qPtr, fbPtr, matPtr, itemCount, supplierCount);
    return idx >= 0 ? idx : null;
  } finally {
    wasm.wasm_dealloc(qPtr, itemBytes);
    wasm.wasm_dealloc(fbPtr, itemBytes);
    wasm.wasm_dealloc(matPtr, matBytes);
  }
}
