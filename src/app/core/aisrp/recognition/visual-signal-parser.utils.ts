/** Pure signal parsing, Aurolis SKU grammar extraction, OCR candidate expansion, and strict name similarity. */
import { foldTurkishToAscii } from '../catalog-knowledge/language-intelligence/name-intelligence.utils';
import { extractTechnicalAttributes } from '../catalog-knowledge/attributes/attribute-intelligence.utils';
import { wasmExtractAurolisSku, wasmScoreProductName } from '../../wasm/wasm-aisrp';

const AUROLIS_SKU_RE = /\b((?:PP(?:OFS|A|M)?[0-9A-Z]{2,14}|RIS\.[0-9A-Z.]{4,14})(?:-[0-9A-Z]{1,4})?)\b/i;
const OCR_DIGIT_MAP: Record<string, string> = { O: '0', I: '1', L: '1', S: '5', B: '8', Z: '2' };

export function canonicalSku(raw: string): string {
  return raw.normalize('NFKC').trim().replace(/\s+/g, '').toUpperCase();
}

export function extractAurolisStockCode(text?: string): string | null {
  if (!text) return null;
  const wasmSku = wasmExtractAurolisSku(text);
  if (wasmSku !== undefined) return wasmSku;
  const cleaned = foldTurkishToAscii(text).replace(/[\s]+/g, ' ');
  const m = AUROLIS_SKU_RE.exec(cleaned);
  return m ? canonicalSku(m[1]) : null;
}

export function generateOcrCodeCandidates(code: string): string[] {
  const canon = canonicalSku(code);
  const out = new Set<string>([canon]);
  const prefixMatch = /^(PPOFS|PPA|PPM|PP)(.+)$/.exec(canon);
  if (prefixMatch) {
    const [, pfx, rest] = prefixMatch;
    const fixed = [...rest].map(ch => (ch === '-' ? '-' : OCR_DIGIT_MAP[ch] ?? ch)).join('');
    out.add(pfx + fixed);
  }
  if (/^\d{12}$/.test(canon)) out.add(`PP${canon}`);
  return [...out];
}

export function scoreNameSimilarity(queryName: string, productName: string): number {
  const wasmScore = wasmScoreProductName(queryName, productName);
  if (wasmScore !== null) return wasmScore;
  const qFold = foldTurkishToAscii(queryName);
  const pFold = foldTurkishToAscii(productName);
  if (!qFold || qFold.length < 3 || !pFold) return 0;
  if (qFold === pFold) return 1;
  const qToks = qFold.split(/[\s\-()/]+/).filter(t => t.length >= 2);
  const pToks = new Set(pFold.split(/[\s\-()/]+/).filter(t => t.length >= 2));
  if (qToks.length === 0 || pToks.size === 0) return 0;
  let hits = 0;
  for (const t of qToks) {
    if (pToks.has(t) || [...pToks].some(pt => pt.length >= 4 && t.length >= 4 && (pt.includes(t) || t.includes(pt)))) hits++;
  }
  const recall = hits / qToks.length;
  const precision = hits / pToks.size;
  if (recall < 0.6) return 0;
  const qAttrs = extractTechnicalAttributes(queryName);
  const pAttrs = extractTechnicalAttributes(productName);
  for (const qa of qAttrs) {
    const sameKey = pAttrs.find(pa => pa.key === qa.key);
    if (sameKey && sameKey.normalizedValue !== qa.normalizedValue) return 0;
  }
  return Number(((recall * 0.65) + (precision * 0.35)).toFixed(4));
}
