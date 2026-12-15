export interface TechnicalQueryAttributes {
  diameter?: string;
  length?: string;
  headType?: string;
  material?: string;
  surface?: string;
  bearingCode?: string;
  seal?: string;
  productType?: string;
  tokens: string[];
}

export interface BarcodeCheckDigitResult {
  valid: boolean;
  checked: boolean;
  reason?: string;
}

const TR_MAP: Record<string, string> = {
  'İ': 'i', 'I': 'i', 'ı': 'i', 'Ş': 's', 'ş': 's', 'Ğ': 'g', 'ğ': 'g',
  'Ü': 'u', 'ü': 'u', 'Ö': 'o', 'ö': 'o', 'Ç': 'c', 'ç': 'c'
};

const OCR_SWAPS: Record<string, readonly string[]> = {
  '0': ['O'], 'O': ['0'], '1': ['I', 'L'], 'I': ['1', 'L'],
  'L': ['1', 'I'], '5': ['S'], 'S': ['5'], '8': ['B'], 'B': ['8']
};

const CHECK_LENGTHS = new Set([8, 12, 13, 14]);
const CHECKED_SYMBOLOGIES = new Set(['EAN_8', 'EAN_13', 'UPC_A', 'ITF_14']);

export function normalizeBarcodeCanonical(raw: string): string {
  const cleaned = raw.normalize('NFKC').trim().replace(/[\s\u200B-\u200D\uFEFF]+/g, '');
  return /^\d+$/.test(cleaned) ? cleaned : cleaned.toUpperCase();
}

export function normalizeSkuCanonical(raw: string): string {
  return raw
    .normalize('NFKC')
    .trim()
    .replace(/\s*([-/\.])\s*/g, '$1')
    .replace(/\s+/g, '-')
    .replace(/[^A-Za-z0-9\-/\.]/g, '')
    .toUpperCase();
}

export function normalizeProductName(raw: string): string {
  const mapped = Array.from(raw, (ch) => TR_MAP[ch] ?? ch).join('');
  return mapped
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function generateOcrCorrectionCandidates(raw: string, maxCandidates = 12): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const cap = Math.max(1, Math.min(maxCandidates, 24));
  const out: string[] = [trimmed];
  const seen = new Set<string>([trimmed]);
  const upper = trimmed.toUpperCase();
  const push = (val: string): void => {
    if (out.length < cap && !seen.has(val)) { seen.add(val); out.push(val); }
  };
  push(upper);
  const chars = Array.from(upper);
  const positions = chars.reduce<number[]>((acc, ch, i) => (OCR_SWAPS[ch] ? [...acc, i] : acc), []);
  for (const pos of positions) {
    for (const alt of OCR_SWAPS[chars[pos]] ?? []) {
      const copy = [...chars];
      copy[pos] = alt;
      push(copy.join(''));
    }
  }
  if (positions.length >= 2) {
    const copy = [...chars];
    copy[positions[0]] = (OCR_SWAPS[chars[positions[0]]] ?? [chars[positions[0]]])[0];
    copy[positions[1]] = (OCR_SWAPS[chars[positions[1]]] ?? [chars[positions[1]]])[0];
    push(copy.join(''));
  }
  return out;
}

export function validateBarcodeCheckDigit(raw: string, symbology?: string): BarcodeCheckDigitResult {
  const canonical = normalizeBarcodeCanonical(raw);
  if (!canonical) return { valid: false, checked: true, reason: 'Empty barcode input' };
  const mustCheck = Boolean(symbology && CHECKED_SYMBOLOGIES.has(symbology));
  if (symbology && !mustCheck) return { valid: true, checked: false };
  if (!/^\d+$/.test(canonical)) {
    return mustCheck ? { valid: false, checked: true, reason: 'Non-numeric GTIN/EAN/UPC barcode' } : { valid: true, checked: false };
  }
  if (!CHECK_LENGTHS.has(canonical.length)) {
    return mustCheck ? { valid: false, checked: true, reason: `Invalid barcode length ${canonical.length}` } : { valid: true, checked: false };
  }
  let sum = 0;
  const bodyLen = canonical.length - 1;
  for (let i = 0; i < bodyLen; i++) {
    sum += Number(canonical[bodyLen - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  }
  const expected = (10 - (sum % 10)) % 10;
  const actual = Number(canonical[bodyLen]);
  return actual === expected
    ? { valid: true, checked: true }
    : { valid: false, checked: true, reason: `Invalid check digit (expected ${expected}, got ${actual})` };
}

export function parseTechnicalQueryAttributes(query: string): TechnicalQueryAttributes {
  const norm = normalizeProductName(query);
  const attrs: TechnicalQueryAttributes = { tokens: norm ? norm.split(' ') : [] };
  const dim = norm.match(/\bm(\d{1,2})\s*[x*]\s*(\d{1,4})\b/);
  if (dim) {
    attrs.diameter = `M${dim[1]}`;
    attrs.length = `${dim[2]}mm`;
  } else {
    const dia = norm.match(/\bm(\d{1,2})\b/);
    if (dia) attrs.diameter = `M${dia[1]}`;
    const len = norm.match(/\b(\d{1,4})\s*mm\b/);
    if (len) attrs.length = `${len[1]}mm`;
  }
  if (/\b(bombe|bmb|button|btn)\b/.test(norm)) attrs.headType = 'bombe';
  else if (/\b(hex|altikose|akb|din 933|din 931)\b/.test(norm)) attrs.headType = 'hex';
  else if (/\b(havsa|csk|din 7991)\b/.test(norm)) attrs.headType = 'countersunk';
  else if (/\b(imbus|allen|socket|din 912)\b/.test(norm)) attrs.headType = 'socket';
  if (/\b(paslanmaz|inox|stainless|a2|a4|304|316)\b/.test(norm)) attrs.material = 'stainless';
  else if (/\b(celik|steel|8 8|10 9|12 9)\b/.test(norm)) attrs.material = 'steel';
  else if (/\b(pirinc|brass)\b/.test(norm)) attrs.material = 'brass';
  if (/\b(galvaniz\w*|cinko|zinc|zn|galv)\b/.test(norm)) attrs.surface = 'zinc';
  else if (/\b(siyah|black|karartma)\b/.test(norm)) attrs.surface = 'black';
  const bearing = norm.match(/\b(6[0-4]\d{2}|302\d{2}|322\d{2}|222\d{2}|511\d{2})\b/);
  if (bearing) attrs.bearingCode = bearing[1];
  if (/\b(2rs\d*|rs|llu)\b/.test(norm)) attrs.seal = '2RS';
  else if (/\b(zz|2z)\b/.test(norm)) attrs.seal = 'ZZ';
  if (/\b(vida|screw|bsl)\b/.test(norm)) attrs.productType = 'screw';
  else if (/\b(civata|bolt|saplama)\b/.test(norm)) attrs.productType = 'bolt';
  else if (/\b(rulman|bearing)\b/.test(norm) || attrs.bearingCode) attrs.productType = 'bearing';
  else if (/\b(pul|rondela|washer)\b/.test(norm)) attrs.productType = 'washer';
  else if (/\b(somun|nut)\b/.test(norm)) attrs.productType = 'nut';
  return attrs;
}

export function extractAttributesRecord(attrs: TechnicalQueryAttributes): Record<string, string> {
  const out: Record<string, string> = {};
  const keys = ['diameter', 'length', 'headType', 'material', 'surface', 'bearingCode', 'seal', 'productType'] as const;
  for (const k of keys) {
    if (attrs[k]) out[k] = attrs[k]!;
  }
  return out;
}
