import { getWasmExports, wasmParseSafeNumber } from '../wasm/wasm-engine';

export type NormalizedCurrency = 'TRY' | 'USD' | 'EUR';
export type NumberLocalePolicy = 'auto' | 'tr' | 'en';
export type NumberParseStatus = 'ok' | 'empty' | 'ambiguous' | 'invalid';

export interface LocalizedNumberParseResult {
  status: NumberParseStatus;
  value: number | null;
  reason?: string;
}

export class UnsupportedCurrencyError extends Error {
  readonly code = 'UNSUPPORTED_CURRENCY' as const;
  readonly rawCurrency: string;

  constructor(rawCurrency: string) {
    super(`Desteklenmeyen para birimi: "${rawCurrency}". İzin verilenler: TRY (₺), USD ($), EUR (€).`);
    this.name = 'UnsupportedCurrencyError';
    this.rawCurrency = rawCurrency;
  }
}

export const CURRENCY_RATES_TO_TRY: Record<string, number> = {
  TRY: 1,
  USD: 34,
  EUR: 37,
  '₺': 1,
  '$': 34,
  '€': 37
};

export function normalizeCurrency(currency: string | null | undefined): NormalizedCurrency | null {
  if (currency === null || currency === undefined) return null;
  const trimmed = String(currency).trim();
  if (!trimmed) return null;
  const upper = trimmed.toUpperCase();
  if (trimmed === '₺' || upper === 'TRY' || upper === 'TL') return 'TRY';
  if (trimmed === '$' || upper === 'USD') return 'USD';
  if (trimmed === '€' || upper === 'EUR') return 'EUR';
  return null;
}

function resolveCurrencyOrThrow(currency: string | null | undefined): NormalizedCurrency {
  if (currency === null || currency === undefined || String(currency).trim() === '') {
    return 'TRY';
  }
  const normalized = normalizeCurrency(currency);
  if (!normalized) {
    throw new UnsupportedCurrencyError(String(currency));
  }
  return normalized;
}

function currencyToWasmCode(currency: NormalizedCurrency): number {
  if (currency === 'USD') return 1;
  if (currency === 'EUR') return 2;
  return 0;
}

export function convertToTry(amount: number, currency?: string | null): number {
  if (!Number.isFinite(amount)) return 0;
  const normalized = resolveCurrencyOrThrow(currency);
  const wasm = getWasmExports();
  if (wasm) {
    return wasm.wasm_convert_to_try(amount, currencyToWasmCode(normalized));
  }
  return amount * CURRENCY_RATES_TO_TRY[normalized];
}

function isValidThousandsGrouping(parts: string[]): boolean {
  if (parts.length < 2) return false;
  const head = parts[0];
  if (head.length < 1 || head.length > 3 || head === '0' || /^0\d/.test(head)) return false;
  return parts.slice(1).every(p => p.length === 3);
}

function toResult(numStr: string): LocalizedNumberParseResult {
  const parsed = Number(numStr);
  return Number.isFinite(parsed)
    ? { status: 'ok', value: parsed }
    : { status: 'invalid', value: null, reason: 'NON_FINITE' };
}

export function parseLocalizedNumber(
  value: unknown,
  policy: NumberLocalePolicy = 'auto'
): LocalizedNumberParseResult {
  if (typeof value === 'number') {
    return Number.isFinite(value)
      ? { status: 'ok', value }
      : { status: 'invalid', value: null, reason: 'NON_FINITE' };
  }
  if (value === null || value === undefined) return { status: 'empty', value: null };
  const raw = String(value).trim();
  if (!raw) return { status: 'empty', value: null };
  if (!/^[+-]?[0-9.,]+$/.test(raw)) {
    return { status: 'invalid', value: null, reason: 'INVALID_CHARACTERS' };
  }

  const sign = raw[0] === '-' || raw[0] === '+' ? raw[0] : '';
  const body = sign ? raw.slice(1) : raw;
  const hasComma = body.includes(',');
  const hasDot = body.includes('.');

  if (hasComma && hasDot) {
    const lastComma = body.lastIndexOf(',');
    const lastDot = body.lastIndexOf('.');
    if (lastComma > lastDot) {
      if (body.indexOf(',') !== lastComma) return { status: 'invalid', value: null, reason: 'MALFORMED_TR' };
      const intStr = body.slice(0, lastComma);
      const fracStr = body.slice(lastComma + 1);
      if (!fracStr || !isValidThousandsGrouping(intStr.split('.'))) {
        return { status: 'invalid', value: null, reason: 'MALFORMED_TR_GROUPING' };
      }
      return toResult(`${sign}${intStr.replace(/\./g, '')}.${fracStr}`);
    }
    if (body.indexOf('.') !== lastDot) return { status: 'invalid', value: null, reason: 'MALFORMED_EN' };
    const intStr = body.slice(0, lastDot);
    const fracStr = body.slice(lastDot + 1);
    if (!fracStr || !isValidThousandsGrouping(intStr.split(','))) {
      return { status: 'invalid', value: null, reason: 'MALFORMED_EN_GROUPING' };
    }
    return toResult(`${sign}${intStr.replace(/,/g, '')}.${fracStr}`);
  }

  if (hasComma || hasDot) {
    const sep = hasComma ? ',' : '.';
    const parts = body.split(sep);
    if (parts.length > 2) {
      if ((policy === 'tr' && sep === ',') || (policy === 'en' && sep === '.')) {
        return { status: 'invalid', value: null, reason: 'MULTIPLE_DECIMAL_SEPARATORS' };
      }
      return isValidThousandsGrouping(parts)
        ? toResult(`${sign}${parts.join('')}`)
        : { status: 'invalid', value: null, reason: 'MALFORMED_GROUPING' };
    }
    const [intPart, fracPart] = parts;
    if (!intPart || !fracPart) return { status: 'invalid', value: null, reason: 'DANGLING_SEPARATOR' };
    const ambiguousGrouping =
      intPart.length >= 1 && intPart.length <= 3 && intPart !== '0' && !/^0\d/.test(intPart) && fracPart.length === 3;
    if (ambiguousGrouping) {
      if (policy === 'auto') return { status: 'ambiguous', value: null, reason: 'AMBIGUOUS_SEPARATOR' };
      const isThousands = (policy === 'tr' && sep === '.') || (policy === 'en' && sep === ',');
      return toResult(isThousands ? `${sign}${intPart}${fracPart}` : `${sign}${intPart}.${fracPart}`);
    }
    if (policy === 'en' && sep === ',') {
      return { status: 'invalid', value: null, reason: 'MALFORMED_EN_GROUPING' };
    }
    return toResult(`${sign}${intPart}.${fracPart}`);
  }

  return toResult(`${sign}${body}`);
}

export function parseSafeNumber(
  value: unknown,
  fallback = 0,
  policy: NumberLocalePolicy = 'auto'
): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  if (value === null || value === undefined) return fallback;
  const raw = String(value).trim();
  if (!raw) return fallback;
  if (policy === 'auto') {
    const wasmVal = wasmParseSafeNumber(raw, fallback);
    if (wasmVal !== null) return wasmVal;
  }
  const parsed = parseLocalizedNumber(raw, policy);
  return parsed.status === 'ok' && parsed.value !== null ? parsed.value : fallback;
}
