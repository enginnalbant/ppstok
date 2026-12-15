import type { StokKarti } from '../../../models';
import { decodeBarcode, resolveScannedBarcode } from './barcode-engine.utils';
import { barcodesMatchNormalized } from './barcode-normalize.utils';

export type LabelMatchMethod = 'product_code' | 'product_code_fuzzy' | 'sku' | 'barcode' | 'none';

export interface LabelReadingInput {
  productCodeText?: string;
  ocrText?: string;
  barcodeValue?: string;
}

export interface LabelMatchResult {
  matched: boolean;
  part: StokKarti | null;
  matchedBy: LabelMatchMethod;
  detectedProductCode: string;
  detectedBarcode: string;
  detectedName: string;
  candidates: string[];
  summary: string;
}

const LABELED_CODE_RE = /(?:ürün\s*kodu|urun\s*kodu|stok\s*kodu|kod|sku|ref|p\/n|part\s*no)\s*[:#=\-]?\s*([A-Z0-9][A-Z0-9\-_./]{1,28})/gi;
const LABELED_NAME_RE = /(?:ürün\s*adı|urun\s*adi|stok\s*adı|stok\s*adi|ürün|urun|tanım|tanim)\s*[:=\-]\s*(.+)/i;
const ALPHANUM_CODE_RE = /\b(?=[A-Z0-9\-_./]{3,24}\b)(?:[A-Z]{1,6}[-_./]?\d{2,10}[A-Z0-9\-_]*|\d{2,6}[-_/][A-Z0-9]{2,10})\b/gi;
const NUMERIC_BARCODE_RE = /\b\d{8,14}\b/g;

const normExact = (val: string) => (val || '').trim().toLowerCase();
const normCompact = (val: string) => normExact(val).replace(/[\s\-_./]+/g, '');
const normLoose = (val: string) =>
  normCompact(val).replace(/[oö]/g, '0').replace(/[ilı|]/g, '1').replace(/s/g, '5').replace(/b/g, '8');

function pushUnique(list: string[], value: string): void {
  const clean = (value || '').trim().replace(/^[:#=\-\s]+|[:;,.\s]+$/g, '');
  if (clean.length >= 2 && !list.some(v => v.toLowerCase() === clean.toLowerCase())) list.push(clean);
}

export function extractProductCodeCandidates(rawText: string): { codes: string[]; barcodes: string[] } {
  const text = (rawText || '').trim();
  if (!text) return { codes: [], barcodes: [] };
  const codes: string[] = [];
  const barcodes: string[] = [];
  for (const m of text.matchAll(LABELED_CODE_RE)) if (m[1]) pushUnique(codes, m[1].toUpperCase());
  for (const m of text.matchAll(ALPHANUM_CODE_RE)) if (m[0]) pushUnique(codes, m[0].toUpperCase());
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (/^[A-Z0-9][A-Z0-9\-_./]{2,22}$/i.test(t) && !/^\d{8,14}$/.test(t)) pushUnique(codes, t.toUpperCase());
  }
  for (const m of text.matchAll(NUMERIC_BARCODE_RE)) if (m[0]) pushUnique(barcodes, m[0]);
  return { codes, barcodes };
}

export function extractProductNameFromLabel(rawText: string, detectedCode: string, detectedBarcode: string): string {
  const lines = (rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  for (const line of lines) {
    const labeled = LABELED_NAME_RE.exec(line);
    if (labeled?.[1]) return labeled[1].trim();
  }
  const codeLower = detectedCode.toLowerCase();
  const barLower = detectedBarcode.toLowerCase();
  for (const line of lines) {
    const lower = line.toLowerCase();
    if (line.length < 3 || /^\d+$/.test(line)) continue;
    if (codeLower && (lower === codeLower || lower.includes('kod'))) continue;
    if (barLower && lower === barLower) continue;
    if (/[a-zA-ZçğıöşüÇĞİÖŞÜ]{3,}/.test(line)) return line;
  }
  return '';
}

function matchByProductCode(candidates: string[], activeParts: StokKarti[]): { part: StokKarti; method: LabelMatchMethod } | null {
  for (const cand of candidates) {
    const key = normExact(cand);
    const exact = activeParts.find(p => normExact(p.productCode) === key);
    if (exact) return { part: exact, method: 'product_code' };
  }
  for (const cand of candidates) {
    const compact = normCompact(cand);
    if (compact.length < 3) continue;
    const hit = activeParts.find(p => normCompact(p.productCode) === compact);
    if (hit) return { part: hit, method: 'product_code' };
  }
  for (const cand of candidates) {
    const key = normExact(cand);
    const bySku = activeParts.find(p => p.sku && normExact(p.sku) === key);
    if (bySku) return { part: bySku, method: 'sku' };
  }
  for (const cand of candidates) {
    const loose = normLoose(cand);
    if (loose.length < 4) continue;
    const fuzzyHits = activeParts.filter(p => normLoose(p.productCode) === loose);
    if (fuzzyHits.length === 1) return { part: fuzzyHits[0], method: 'product_code_fuzzy' };
  }
  return null;
}

export function resolveLabelReading(reading: LabelReadingInput, parts: StokKarti[], barcodePrefix = 'INV-'): LabelMatchResult {
  const activeParts = parts.filter(p => !p.archived);
  const rawCodeText = (reading.productCodeText || '').trim();
  const rawOcr = (reading.ocrText || '').trim();
  const rawBarcode = (reading.barcodeValue || '').trim();

  const fromCodeZone = extractProductCodeCandidates(rawCodeText);
  const fromFullOcr = extractProductCodeCandidates(rawOcr);
  const codeCandidates: string[] = [];

  fromCodeZone.codes.forEach(c => pushUnique(codeCandidates, c));
  fromFullOcr.codes.forEach(c => pushUnique(codeCandidates, c));
  if (rawCodeText && !rawCodeText.includes('\n') && !/\s/.test(rawCodeText) && rawCodeText.length <= 28) {
    pushUnique(codeCandidates, rawCodeText);
  }
  if (rawBarcode) {
    const decoded = decodeBarcode(rawBarcode, barcodePrefix);
    if (decoded.entityType === 'PA' && decoded.entityId) pushUnique(codeCandidates, decoded.entityId);
    if (!/^\d{8,14}$/.test(rawBarcode)) pushUnique(codeCandidates, rawBarcode);
  }

  const barcodeCandidates: string[] = [];
  if (rawBarcode) pushUnique(barcodeCandidates, rawBarcode);
  fromCodeZone.barcodes.forEach(b => pushUnique(barcodeCandidates, b));
  fromFullOcr.barcodes.forEach(b => pushUnique(barcodeCandidates, b));

  const detectedProductCode = codeCandidates[0] || '';
  const detectedBarcode = barcodeCandidates[0] || '';
  const detectedName = extractProductNameFromLabel(`${rawCodeText}\n${rawOcr}`, detectedProductCode, detectedBarcode);

  // PRIORITY 1: Match by Product Code (Ürün Kodu — en sağlıklı ve öncelikli yöntem)
  const codeHit = matchByProductCode(codeCandidates, activeParts);
  if (codeHit) {
    const tag = codeHit.method === 'product_code_fuzzy' ? 'Ürün Kodu (OCR düzeltme)' : codeHit.method === 'sku' ? 'SKU' : 'Ürün Kodu';
    return {
      matched: true, part: codeHit.part, matchedBy: codeHit.method,
      detectedProductCode: codeHit.part.productCode, detectedBarcode, detectedName: codeHit.part.productName,
      candidates: codeCandidates, summary: `${tag} ile eşleşti: ${codeHit.part.productCode} — ${codeHit.part.productName}`
    };
  }

  // PRIORITY 2: Fallback to Barcode image / number when Product Code didn't match
  for (const bc of barcodeCandidates) {
    const byBarcode = activeParts.find(p => barcodesMatchNormalized(p.barcode, bc));
    const hit = byBarcode || resolveScannedBarcode(bc, activeParts, [], [], barcodePrefix).part;
    if (hit) {
      return {
        matched: true, part: hit, matchedBy: 'barcode',
        detectedProductCode: detectedProductCode || hit.productCode, detectedBarcode: bc, detectedName: hit.productName,
        candidates: codeCandidates, summary: `Barkod yedeği ile eşleşti (${bc}): ${hit.productCode} — ${hit.productName}`
      };
    }
  }

  const labelDisplay = detectedProductCode || detectedBarcode || rawCodeText || 'Bilinmeyen Etiket';
  return {
    matched: false, part: null, matchedBy: 'none',
    detectedProductCode, detectedBarcode, detectedName, candidates: codeCandidates,
    summary: `"${labelDisplay}" stok listenizde bulunamadı. Yeni stok kartı olarak eklemek ister misiniz?`
  };
}
