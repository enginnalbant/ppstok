import { getWasmExports } from './wasm-engine';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const TEXT_MODE_MAP: Record<string, number> = {
  uppercase: 0,
  lowercase: 1,
  titlecase: 2,
  trim: 3,
  sort: 4,
  reverse: 5,
  slugify: 6
};

const SHIPMENT_LABELS = ['Açık', 'Hazırlanıyor', 'Sevk Edildi', 'Teslim Edildi'] as const;

function runUtf8Transform(input: string, invoke: (ptr: number, len: number) => number): string | null {
  const wasm = getWasmExports();
  if (!wasm) return null;
  const bytes = encoder.encode(input);
  const allocLen = bytes.length || 1;
  const ptr = wasm.wasm_alloc(allocLen);
  if (!ptr) return null;

  try {
    if (bytes.length > 0) new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    const outLen = invoke(ptr, bytes.length);
    if (outLen === 0) return '';
    const outPtr = wasm.wasm_result_ptr();
    return decoder.decode(new Uint8Array(wasm.memory.buffer, outPtr, outLen));
  } finally {
    wasm.wasm_dealloc(ptr, allocLen);
  }
}

export function wasmCleanTurkishMojibake(input: string): string | null {
  const wasm = getWasmExports();
  if (!wasm) return null;
  return runUtf8Transform(input, (ptr, len) => wasm.wasm_clean_turkish_mojibake(ptr, len));
}

export function wasmNormalizeTurkish(input: string): string | null {
  const wasm = getWasmExports();
  if (!wasm) return null;
  return runUtf8Transform(input, (ptr, len) => wasm.wasm_normalize_turkish(ptr, len));
}

export function wasmTurkishTextTransform(input: string, mode: string): string | null {
  const wasm = getWasmExports();
  const modeCode = TEXT_MODE_MAP[mode];
  if (!wasm || modeCode === undefined) return null;
  return runUtf8Transform(input, (ptr, len) => wasm.wasm_turkish_text_transform(ptr, len, modeCode));
}

export function wasmComputeTextStats(
  input: string
): { charCount: number; wordCount: number; lineCount: number } | null {
  const wasm = getWasmExports();
  if (!wasm) return null;
  const bytes = encoder.encode(input);
  const allocLen = bytes.length || 1;
  const ptr = wasm.wasm_alloc(allocLen);
  const outPtr = wasm.wasm_alloc(12);
  if (!ptr || !outPtr) return null;

  try {
    if (bytes.length > 0) new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    wasm.wasm_compute_text_stats(ptr, bytes.length, outPtr);
    const out = new Uint32Array(wasm.memory.buffer, outPtr, 3);
    return { charCount: out[0], wordCount: out[1], lineCount: out[2] };
  } finally {
    wasm.wasm_dealloc(ptr, allocLen);
    wasm.wasm_dealloc(outPtr, 12);
  }
}

export function wasmCariAbbreviation(name: string): string | null {
  const wasm = getWasmExports();
  if (!wasm) return null;
  return runUtf8Transform(name, (ptr, len) => wasm.wasm_cari_abbreviation(ptr, len));
}

export function wasmClassifyShipmentStatus(
  raw: string
): 'Açık' | 'Hazırlanıyor' | 'Sevk Edildi' | 'Teslim Edildi' | null {
  const wasm = getWasmExports();
  if (!wasm) return null;
  const bytes = encoder.encode(raw);
  const allocLen = bytes.length || 1;
  const ptr = wasm.wasm_alloc(allocLen);
  if (!ptr) return null;

  try {
    if (bytes.length > 0) new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    const code = wasm.wasm_classify_shipment_status(ptr, bytes.length);
    return SHIPMENT_LABELS[code] ?? 'Açık';
  } finally {
    wasm.wasm_dealloc(ptr, allocLen);
  }
}

export function wasmIsInternationalAddress(address: string): boolean | null {
  const wasm = getWasmExports();
  if (!wasm) return null;
  const bytes = encoder.encode(address);
  const allocLen = bytes.length || 1;
  const ptr = wasm.wasm_alloc(allocLen);
  if (!ptr) return null;

  try {
    if (bytes.length > 0) new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    return wasm.wasm_is_international_address(ptr, bytes.length) !== 0;
  } finally {
    wasm.wasm_dealloc(ptr, allocLen);
  }
}
