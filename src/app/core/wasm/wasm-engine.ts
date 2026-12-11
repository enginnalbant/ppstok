/**
 * Rust/WebAssembly Bridge for siparis_engine.wasm.
 * Loads asynchronously in the browser (or from disk in Node tests) and provides
 * zero-overhead numeric, financial, inventory, KPI, and Turkish search acceleration.
 */

import type { SiparisWasmExports, WasmReconciliationResult } from './wasm-types';
export type { SiparisWasmExports, WasmReconciliationResult };

const textEncoder = new TextEncoder();
let wasmInstance: SiparisWasmExports | null = null;
let loadPromise: Promise<boolean> | null = null;

export const getWasmExports = (): SiparisWasmExports | null => wasmInstance;
export const isWasmReady = (): boolean => wasmInstance !== null;

export async function initWasmFromBytes(bytes: BufferSource): Promise<boolean> {
  try {
    const result = await WebAssembly.instantiate(bytes, {});
    wasmInstance = result.instance.exports as unknown as SiparisWasmExports;
    return true;
  } catch (err) {
    console.warn('Rust WASM initialization failed, using TS fallback:', err);
    return false;
  }
}

export async function initWasmEngine(wasmUrl = '/assets/wasm/siparis_engine.wasm'): Promise<boolean> {
  if (wasmInstance) return true;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      if (typeof fetch !== 'function') return false;
      const response = await fetch(wasmUrl);
      if (!response.ok) return false;
      return await initWasmFromBytes(await response.arrayBuffer());
    } catch {
      return false;
    }
  })();

  return loadPromise;
}

export function wasmComputeInventoryValuation(quantities: number[], unitPrices: number[]): number | null {
  const wasm = wasmInstance;
  const len = Math.min(quantities.length, unitPrices.length);
  if (!wasm || len === 0) return null;

  const byteLen = len * 8;
  const qtyPtr = wasm.wasm_alloc(byteLen);
  const pricePtr = wasm.wasm_alloc(byteLen);
  if (!qtyPtr || !pricePtr) return null;

  try {
    new Float64Array(wasm.memory.buffer, qtyPtr, len).set(quantities.slice(0, len));
    new Float64Array(wasm.memory.buffer, pricePtr, len).set(unitPrices.slice(0, len));
    return wasm.wasm_inventory_valuation(qtyPtr, pricePtr, len);
  } finally {
    wasm.wasm_dealloc(qtyPtr, byteLen);
    wasm.wasm_dealloc(pricePtr, byteLen);
  }
}

export function wasmScoreTurkishMatch(haystack: string, query: string): number | null {
  const wasm = wasmInstance;
  if (!wasm) return null;
  const hayBytes = textEncoder.encode(haystack);
  const qBytes = textEncoder.encode(query);
  const hayPtr = wasm.wasm_alloc(hayBytes.length || 1);
  const qPtr = wasm.wasm_alloc(qBytes.length || 1);
  if (!hayPtr || !qPtr) return null;

  try {
    if (hayBytes.length > 0) new Uint8Array(wasm.memory.buffer, hayPtr, hayBytes.length).set(hayBytes);
    if (qBytes.length > 0) new Uint8Array(wasm.memory.buffer, qPtr, qBytes.length).set(qBytes);
    return wasm.wasm_score_turkish_match(hayPtr, hayBytes.length, qPtr, qBytes.length);
  } finally {
    wasm.wasm_dealloc(hayPtr, hayBytes.length || 1);
    wasm.wasm_dealloc(qPtr, qBytes.length || 1);
  }
}

export function wasmParseSafeNumber(raw: string, fallback: number): number | null {
  const wasm = wasmInstance;
  if (!wasm) return null;
  const bytes = textEncoder.encode(raw);
  const ptr = wasm.wasm_alloc(bytes.length || 1);
  if (!ptr) return null;

  try {
    if (bytes.length > 0) new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    return wasm.wasm_parse_safe_number(ptr, bytes.length, fallback);
  } finally {
    wasm.wasm_dealloc(ptr, bytes.length || 1);
  }
}

export function wasmComputeReconciliation(amounts: number[], directions: Array<'A' | 'B' | 0 | 1>): WasmReconciliationResult | null {
  const wasm = wasmInstance;
  if (!wasm) return null;
  const len = Math.min(amounts.length, directions.length);
  if (len === 0) return { runningBalances: [], totalBalance: 0, totalCredit: 0, totalDebit: 0 };

  const f64Bytes = len * 8;
  const amtPtr = wasm.wasm_alloc(f64Bytes);
  const dirPtr = wasm.wasm_alloc(len);
  const outPtr = wasm.wasm_alloc(f64Bytes);
  const sumPtr = wasm.wasm_alloc(24);
  if (!amtPtr || !dirPtr || !outPtr || !sumPtr) return null;

  try {
    new Float64Array(wasm.memory.buffer, amtPtr, len).set(amounts.slice(0, len));
    const dirView = new Uint8Array(wasm.memory.buffer, dirPtr, len);
    for (let i = 0; i < len; i++) dirView[i] = directions[i] === 'A' || directions[i] === 0 ? 0 : 1;
    wasm.wasm_compute_running_balances(amtPtr, dirPtr, outPtr, sumPtr, len);
    const runningBalances = Array.from(new Float64Array(wasm.memory.buffer, outPtr, len));
    const summary = new Float64Array(wasm.memory.buffer, sumPtr, 3);
    return { runningBalances, totalBalance: summary[0], totalCredit: summary[1], totalDebit: summary[2] };
  } finally {
    wasm.wasm_dealloc(amtPtr, f64Bytes);
    wasm.wasm_dealloc(dirPtr, len);
    wasm.wasm_dealloc(outPtr, f64Bytes);
    wasm.wasm_dealloc(sumPtr, 24);
  }
}

export function wasmComputeMutabakat(ourBalance: number, supplierBalance: number): { diff: number; isReconciled: boolean } | null {
  const wasm = wasmInstance;
  if (!wasm) return null;
  return { diff: wasm.wasm_mutabakat_diff(ourBalance, supplierBalance), isReconciled: wasm.wasm_is_mutabakat_matched(ourBalance, supplierBalance) !== 0 };
}

export function wasmDetectCsvDelimiter(sample: string): ';' | ',' | '\t' | null {
  const wasm = wasmInstance;
  if (!wasm) return null;
  const bytes = textEncoder.encode(sample);
  const ptr = wasm.wasm_alloc(bytes.length || 1);
  if (!ptr) return null;
  try {
    if (bytes.length > 0) new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    const code = wasm.wasm_detect_csv_delimiter(ptr, bytes.length);
    return code === 59 ? ';' : code === 9 ? '\t' : ',';
  } finally {
    wasm.wasm_dealloc(ptr, bytes.length || 1);
  }
}
