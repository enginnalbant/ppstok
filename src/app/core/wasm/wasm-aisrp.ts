/**
 * Rust/WASM bridge for AISRP hot-path computer vision & barcode validation kernels.
 * Returns `null` when WASM is not yet loaded so callers fall back transparently to pure TS.
 */
import { getWasmExports } from './wasm-engine';

const textEncoder = new TextEncoder();

export interface WasmImageQualityMetrics {
  readonly sharpnessScore: number;
  readonly brightnessScore: number;
  readonly contrastScore: number;
  readonly glareRatio: number;
}

export function wasmAnalyzeImageQuality(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): WasmImageQualityMetrics | null {
  const wasm = getWasmExports();
  const byteLen = width * height * 4;
  if (!wasm?.wasm_analyze_image_quality || byteLen <= 0 || rgba.length < byteLen) return null;
  const rgbaPtr = wasm.wasm_alloc(byteLen);
  const outPtr = wasm.wasm_alloc(32);
  if (!rgbaPtr || !outPtr) return null;
  try {
    new Uint8Array(wasm.memory.buffer, rgbaPtr, byteLen).set(rgba.subarray(0, byteLen));
    const ok = wasm.wasm_analyze_image_quality(rgbaPtr, width, height, outPtr);
    if (!ok) return null;
    const out = new Float64Array(wasm.memory.buffer, outPtr, 4);
    return {
      sharpnessScore: out[0],
      brightnessScore: out[1],
      contrastScore: out[2],
      glareRatio: out[3],
    };
  } finally {
    wasm.wasm_dealloc(rgbaPtr, byteLen);
    wasm.wasm_dealloc(outPtr, 32);
  }
}

export function wasmEnhanceRgbaFrame(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  mode: 'contrast' | 'adaptive_threshold'
): Uint8ClampedArray | null {
  const wasm = getWasmExports();
  const byteLen = width * height * 4;
  if (!wasm?.wasm_enhance_rgba_frame || byteLen <= 0 || rgba.length < byteLen) return null;
  const rgbaPtr = wasm.wasm_alloc(byteLen);
  if (!rgbaPtr) return null;
  try {
    new Uint8Array(wasm.memory.buffer, rgbaPtr, byteLen).set(rgba.subarray(0, byteLen));
    const ok = wasm.wasm_enhance_rgba_frame(rgbaPtr, width, height, mode === 'contrast' ? 0 : 1);
    if (!ok) return null;
    const copy = new Uint8ClampedArray(byteLen);
    copy.set(new Uint8Array(wasm.memory.buffer, rgbaPtr, byteLen));
    return copy;
  } finally {
    wasm.wasm_dealloc(rgbaPtr, byteLen);
  }
}

export function wasmComputeOtsuThreshold(rgba: Uint8ClampedArray | Uint8Array, pixelCount: number): number | null {
  const wasm = getWasmExports();
  const byteLen = pixelCount * 4;
  if (!wasm?.wasm_compute_otsu_threshold || byteLen <= 0 || rgba.length < byteLen) return null;
  const rgbaPtr = wasm.wasm_alloc(byteLen);
  if (!rgbaPtr) return null;
  try {
    new Uint8Array(wasm.memory.buffer, rgbaPtr, byteLen).set(rgba.subarray(0, byteLen));
    return wasm.wasm_compute_otsu_threshold(rgbaPtr, pixelCount);
  } finally {
    wasm.wasm_dealloc(rgbaPtr, byteLen);
  }
}

export function wasmValidateGtinChecksum(digits: string): boolean | null {
  const wasm = getWasmExports();
  if (!wasm?.wasm_validate_gtin_checksum || !digits) return null;
  const bytes = textEncoder.encode(digits);
  const ptr = wasm.wasm_alloc(bytes.length || 1);
  if (!ptr) return null;
  try {
    new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    return wasm.wasm_validate_gtin_checksum(ptr, bytes.length) === 1;
  } finally {
    wasm.wasm_dealloc(ptr, bytes.length || 1);
  }
}

const textDecoder = new TextDecoder();

export function wasmExtractAurolisSku(raw: string): string | null | undefined {
  const wasm = getWasmExports();
  if (!wasm?.wasm_aisrp_extract_sku || !wasm.wasm_result_ptr) return undefined;
  const bytes = textEncoder.encode(raw);
  const ptr = wasm.wasm_alloc(bytes.length || 1);
  if (!ptr) return undefined;
  try {
    if (bytes.length > 0) new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    const outLen = wasm.wasm_aisrp_extract_sku(ptr, bytes.length);
    if (outLen === 0) return null;
    const outPtr = wasm.wasm_result_ptr();
    return textDecoder.decode(new Uint8Array(wasm.memory.buffer, outPtr, outLen));
  } finally {
    wasm.wasm_dealloc(ptr, bytes.length || 1);
  }
}

export function wasmScoreProductName(queryName: string, productName: string): number | null {
  const wasm = getWasmExports();
  if (!wasm?.wasm_aisrp_score_name) return null;
  const qBytes = textEncoder.encode(queryName);
  const pBytes = textEncoder.encode(productName);
  const qPtr = wasm.wasm_alloc(qBytes.length || 1);
  const pPtr = wasm.wasm_alloc(pBytes.length || 1);
  if (!qPtr || !pPtr) return null;
  try {
    if (qBytes.length > 0) new Uint8Array(wasm.memory.buffer, qPtr, qBytes.length).set(qBytes);
    if (pBytes.length > 0) new Uint8Array(wasm.memory.buffer, pPtr, pBytes.length).set(pBytes);
    return wasm.wasm_aisrp_score_name(qPtr, qBytes.length, pPtr, pBytes.length) / 10000;
  } finally {
    wasm.wasm_dealloc(qPtr, qBytes.length || 1);
    wasm.wasm_dealloc(pPtr, pBytes.length || 1);
  }
}
