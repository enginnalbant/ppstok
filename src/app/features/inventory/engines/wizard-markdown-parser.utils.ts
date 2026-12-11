import type { StokKarti } from '../../../models';

export type MarkdownMatchStatus = 'matched' | 'unmatched' | 'ambiguous' | 'duplicate' | 'invalid_qty';

export interface MarkdownParsedRow {
  lineNumber: number;
  rawLine: string;
  queryToken: string;
  quantity: number;
  status: MarkdownMatchStatus;
  part: StokKarti | null;
  candidates: StokKarti[];
  message: string;
}

const QTY_SUFFIX_RE = /(?:[|;,\t]+|\s+[xX×*:]\s*|\s*:\s*|\s+-\s+)(\d+(?:[.,]\d+)?)\s*(?:ad(?:et)?|kg|mt|m|lt|pk|kutu)?\s*$/i;
const TRAILING_NUM_RE = /^(.+?)\s+(\d+(?:[.,]\d+)?)\s*(?:ad(?:et)?|kg|mt|m|lt|pk|kutu)?$/i;

function normalizeKey(v?: string): string {
  return (v || '').trim().replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase().replace(/\s+/g, ' ');
}

function cleanMarkdownLine(raw: string): string {
  return raw
    .trim()
    .replace(/^[-*+•]\s+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/^\[[ xX]?\]\s*/, '')
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .trim();
}

function splitTokenAndQty(cleaned: string): { token: string; qty: number | null; rawQtyInvalid: boolean } {
  if (cleaned.includes('|')) {
    const cols = cleaned.split('|').map(c => c.trim()).filter(Boolean);
    if (cols.length >= 2) {
      const lastNum = Number(cols[cols.length - 1].replace(',', '.'));
      if (Number.isFinite(lastNum)) return { token: cols[0], qty: lastNum, rawQtyInvalid: lastNum <= 0 };
      if (/^-?\d/.test(cols[cols.length - 1])) return { token: cols[0], qty: null, rawQtyInvalid: true };
      return { token: cols[0], qty: 1, rawQtyInvalid: false };
    }
  }
  const suffixMatch = cleaned.match(QTY_SUFFIX_RE);
  if (suffixMatch) {
    const qty = Number(suffixMatch[1].replace(',', '.'));
    const token = cleaned.slice(0, suffixMatch.index).trim();
    return { token, qty: Number.isFinite(qty) ? qty : null, rawQtyInvalid: !Number.isFinite(qty) || qty <= 0 };
  }
  const negMatch = cleaned.match(/(?:[;,\t:]|\s+[xX×*])\s*(-\d+(?:[.,]\d+)?)\s*$/);
  if (negMatch) {
    return { token: cleaned.slice(0, negMatch.index).trim(), qty: Number(negMatch[1]), rawQtyInvalid: true };
  }
  const trailMatch = cleaned.match(TRAILING_NUM_RE);
  if (trailMatch && !/^[0-9-]+$/.test(cleaned)) {
    const qty = Number(trailMatch[2].replace(',', '.'));
    return { token: trailMatch[1].trim(), qty, rawQtyInvalid: !Number.isFinite(qty) || qty <= 0 };
  }
  return { token: cleaned, qty: 1, rawQtyInvalid: false };
}

function findMatchingParts(token: string, parts: StokKarti[]): StokKarti[] {
  const norm = normalizeKey(token);
  if (!norm) return [];
  const exact = parts.filter(
    p =>
      !p.archived &&
      (normalizeKey(p.productCode) === norm ||
        normalizeKey(p.sku) === norm ||
        normalizeKey(p.barcode) === norm ||
        normalizeKey(p.productName) === norm)
  );
  if (exact.length > 0) return exact;
  return parts.filter(
    p =>
      !p.archived &&
      (normalizeKey(p.productCode).includes(norm) ||
        normalizeKey(p.sku).includes(norm) ||
        normalizeKey(p.barcode).includes(norm) ||
        normalizeKey(p.productName).includes(norm))
  );
}

export function parseWizardMarkdownInput(rawInput: string, parts: StokKarti[]): MarkdownParsedRow[] {
  const rows: MarkdownParsedRow[] = [];
  const seenPartIds = new Set<string>();
  const lines = rawInput.split(/\r?\n/);

  lines.forEach((rawLine, idx) => {
    const cleaned = cleanMarkdownLine(rawLine);
    if (!cleaned || /^#{1,6}\s+/.test(cleaned) || /^[-:\s|]+$/.test(cleaned)) return;
    if (/^(stok kodu|ürün|product|kod)\b/i.test(cleaned) && cleaned.includes('|')) return;

    const { token, qty, rawQtyInvalid } = splitTokenAndQty(cleaned);
    if (rawQtyInvalid || qty === null || qty <= 0) {
      rows.push({
        lineNumber: idx + 1, rawLine, queryToken: token || cleaned, quantity: qty ?? 0,
        status: 'invalid_qty', part: null, candidates: [],
        message: 'Geçersiz veya sıfır/negatif miktar belirtildi.'
      });
      return;
    }

    const matches = findMatchingParts(token, parts);
    if (matches.length === 0) {
      rows.push({
        lineNumber: idx + 1, rawLine, queryToken: token, quantity: qty,
        status: 'unmatched', part: null, candidates: [],
        message: `"${token}" ile eşleşen ürün bulunamadı.`
      });
    } else if (matches.length > 1) {
      rows.push({
        lineNumber: idx + 1, rawLine, queryToken: token, quantity: qty,
        status: 'ambiguous', part: null, candidates: matches.slice(0, 6),
        message: `"${token}" için ${matches.length} olası ürün bulundu; seçim yapın.`
      });
    } else {
      const part = matches[0];
      if (seenPartIds.has(part.id)) {
        rows.push({
          lineNumber: idx + 1, rawLine, queryToken: token, quantity: qty,
          status: 'duplicate', part, candidates: [part],
          message: `${part.productCode} listede tekrar ediyor (miktar manuel birleştirilebilir).`
        });
      } else {
        seenPartIds.add(part.id);
        rows.push({
          lineNumber: idx + 1, rawLine, queryToken: token, quantity: qty,
          status: 'matched', part, candidates: [part],
          message: `${part.productCode} · ${part.productName} (+${qty} ${part.unit})`
        });
      }
    }
  });

  return rows;
}
