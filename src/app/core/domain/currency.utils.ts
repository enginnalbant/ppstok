import { getWasmExports, wasmParseSafeNumber } from '../wasm/wasm-engine';

export const CURRENCY_RATES_TO_TRY: Record<string, number> = {
  '₺': 1,
  '$': 34,
  '€': 37
};

function currencyToCode(currency: string): number {
  if (currency === '$' || currency === 'USD') return 1;
  if (currency === '€' || currency === 'EUR') return 2;
  return 0;
}

export function convertToTry(amount: number, currency: string): number {
  const wasm = getWasmExports();
  if (wasm) {
    return wasm.wasm_convert_to_try(amount, currencyToCode(currency));
  }
  const rate = CURRENCY_RATES_TO_TRY[currency] ?? 1;
  return amount * rate;
}

export function parseSafeNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (value === null || value === undefined) return fallback;
  const raw = String(value).trim();
  if (!raw) return fallback;

  const wasmVal = wasmParseSafeNumber(raw, fallback);
  if (wasmVal !== null) return wasmVal;

  const normalized =
    raw.includes(',') && raw.includes('.')
      ? raw.replace(/\./g, '').replace(',', '.')
      : raw.replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
}
