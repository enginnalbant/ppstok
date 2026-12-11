import { getWasmExports } from './wasm-engine';
import type { WasmBatchFinancialResult } from './wasm-types';

const STATUS_LABELS = ['Açık', 'Kısmi Teslim', 'Tamamlandı', 'İptal'] as const;

export function wasmComputeBatchFinancials(packedRows: number[]): WasmBatchFinancialResult | null {
  const wasm = getWasmExports();
  const itemCount = Math.floor(packedRows.length / 7);
  if (!wasm || itemCount === 0) return null;

  const inBytes = itemCount * 7 * 8;
  const inPtr = wasm.wasm_alloc(inBytes);
  const outPtr = wasm.wasm_alloc(5 * 8);
  if (!inPtr || !outPtr) return null;

  try {
    new Float64Array(wasm.memory.buffer, inPtr, itemCount * 7).set(packedRows.slice(0, itemCount * 7));
    if (wasm.wasm_compute_batch_financials(inPtr, itemCount, outPtr) === 0) return null;
    const out = new Float64Array(wasm.memory.buffer, outPtr, 5);
    return {
      totalSubtotal: out[0],
      totalVat: out[1],
      totalWithVat: out[2],
      totalTevkifat: out[3],
      totalNetPayable: out[4]
    };
  } finally {
    wasm.wasm_dealloc(inPtr, inBytes);
    wasm.wasm_dealloc(outPtr, 40);
  }
}

export function wasmClassifyOrderStatus(
  cancelled: boolean,
  isClosed: boolean,
  markedCompleted: boolean,
  ordered: number[],
  received: number[]
): 'Açık' | 'Kısmi Teslim' | 'Tamamlandı' | 'İptal' | null {
  const wasm = getWasmExports();
  if (!wasm) return null;

  const len = Math.min(ordered.length, received.length);
  if (len === 0) {
    const code = wasm.wasm_classify_order_status(cancelled ? 1 : 0, isClosed ? 1 : 0, markedCompleted ? 1 : 0, 0, 0, 0);
    return STATUS_LABELS[code] ?? 'Açık';
  }

  const byteLen = len * 8;
  const ordPtr = wasm.wasm_alloc(byteLen);
  const recPtr = wasm.wasm_alloc(byteLen);
  if (!ordPtr || !recPtr) return null;

  try {
    new Float64Array(wasm.memory.buffer, ordPtr, len).set(ordered.slice(0, len));
    new Float64Array(wasm.memory.buffer, recPtr, len).set(received.slice(0, len));
    const code = wasm.wasm_classify_order_status(
      cancelled ? 1 : 0,
      isClosed ? 1 : 0,
      markedCompleted ? 1 : 0,
      ordPtr,
      recPtr,
      len
    );
    return STATUS_LABELS[code] ?? 'Açık';
  } finally {
    wasm.wasm_dealloc(ordPtr, byteLen);
    wasm.wasm_dealloc(recPtr, byteLen);
  }
}

export function wasmComputeFulfillmentPct(ordered: number[], received: number[]): number | null {
  const wasm = getWasmExports();
  const len = Math.min(ordered.length, received.length);
  if (!wasm) return null;
  if (len === 0) return 0;

  const byteLen = len * 8;
  const ordPtr = wasm.wasm_alloc(byteLen);
  const recPtr = wasm.wasm_alloc(byteLen);
  if (!ordPtr || !recPtr) return null;

  try {
    new Float64Array(wasm.memory.buffer, ordPtr, len).set(ordered.slice(0, len));
    new Float64Array(wasm.memory.buffer, recPtr, len).set(received.slice(0, len));
    return wasm.wasm_compute_fulfillment_pct(ordPtr, recPtr, len);
  } finally {
    wasm.wasm_dealloc(ordPtr, byteLen);
    wasm.wasm_dealloc(recPtr, byteLen);
  }
}

export function wasmComputeAggregateFulfillmentRatio(ordered: number[], received: number[]): number | null {
  const wasm = getWasmExports();
  const len = Math.min(ordered.length, received.length);
  if (!wasm) return null;
  if (len === 0) return 100;

  const byteLen = len * 8;
  const ordPtr = wasm.wasm_alloc(byteLen);
  const recPtr = wasm.wasm_alloc(byteLen);
  if (!ordPtr || !recPtr) return null;

  try {
    new Float64Array(wasm.memory.buffer, ordPtr, len).set(ordered.slice(0, len));
    new Float64Array(wasm.memory.buffer, recPtr, len).set(received.slice(0, len));
    return wasm.wasm_compute_aggregate_fulfillment_ratio(ordPtr, recPtr, len);
  } finally {
    wasm.wasm_dealloc(ordPtr, byteLen);
    wasm.wasm_dealloc(recPtr, byteLen);
  }
}

export function wasmComputeTrendHeights(quantities: number[]): number[] | null {
  const wasm = getWasmExports();
  const len = quantities.length;
  if (!wasm || len === 0) return null;

  const inBytes = len * 8;
  const outBytes = len * 4;
  const inPtr = wasm.wasm_alloc(inBytes);
  const outPtr = wasm.wasm_alloc(outBytes);
  if (!inPtr || !outPtr) return null;

  try {
    new Float64Array(wasm.memory.buffer, inPtr, len).set(quantities);
    wasm.wasm_compute_trend_heights(inPtr, outPtr, len);
    return Array.from(new Uint32Array(wasm.memory.buffer, outPtr, len));
  } finally {
    wasm.wasm_dealloc(inPtr, inBytes);
    wasm.wasm_dealloc(outPtr, outBytes);
  }
}
