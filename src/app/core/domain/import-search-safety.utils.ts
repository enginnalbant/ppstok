/**
 * Strict localized numeric parsing, spreadsheet formula neutralization,
 * and deterministic layered search ranking (Client Platform Specs 04 §2/§4 & 05 §3).
 */

export type NumberLocale = 'tr-TR' | 'en-US';
export type ParsedNumberResult =
  | { readonly ok: true; readonly value: number }
  | { readonly ok: false; readonly reason: string };

export function parseLocalizedNumberStrict(raw: string, locale: NumberLocale = 'tr-TR'): ParsedNumberResult {
  const s = (raw ?? '').trim().replace(/\s+/g, '');
  if (!s) return { ok: false, reason: 'Boş sayısal değer' };

  let normalized = s;
  if (locale === 'tr-TR') {
    if (!/^-?(\d{1,3}(\.\d{3})*|\d+)(,\d+)?$/.test(s)) {
      return { ok: false, reason: `Geçersiz veya belirsiz TR sayı formatı: '${raw}'` };
    }
    normalized = s.replace(/\./g, '').replace(',', '.');
  } else {
    if (!/^-?(\d{1,3}(,\d{3})*|\d+)(\.\d+)?$/.test(s)) {
      return { ok: false, reason: `Invalid or ambiguous EN number format: '${raw}'` };
    }
    normalized = s.replace(/,/g, '');
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return { ok: false, reason: `Sonlu olmayan sayı: '${raw}'` };
  return { ok: true, value: num };
}

export function neutralizeSpreadsheetFormula(value: string): string {
  const s = value ?? '';
  if (/^[=+\-@\t\r]/.test(s)) return `'${s}`;
  return s;
}

export type SearchMatchKind =
  | 'EXACT_VERIFIED_ID'
  | 'EXACT_CODE_OR_NAME'
  | 'VERIFIED_ALIAS'
  | 'TOKEN_PHRASE'
  | 'SEMANTIC_SUGGESTION';

const SEARCH_RANK_PRIORITY: Readonly<Record<SearchMatchKind, number>> = {
  EXACT_VERIFIED_ID: 100,
  EXACT_CODE_OR_NAME: 80,
  VERIFIED_ALIAS: 60,
  TOKEN_PHRASE: 40,
  SEMANTIC_SUGGESTION: 20
};

export function searchRankScore(kind: SearchMatchKind): number {
  return SEARCH_RANK_PRIORITY[kind];
}

export function sortSearchResultsByPrecedence<T extends { readonly matchKind: SearchMatchKind }>(
  items: readonly T[]
): T[] {
  return [...items].sort((a, b) => searchRankScore(b.matchKind) - searchRankScore(a.matchKind));
}
