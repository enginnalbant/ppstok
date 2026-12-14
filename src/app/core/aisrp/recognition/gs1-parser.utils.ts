import type { Gs1ParsedData } from '../../../models';

const GS_CHAR = '\u001d';
const SYMBOLOGY_PREFIX_RE = /^\](?:C1|d2|Q3|e0|J1)/;
const FIXED_AI_LENGTHS: Record<string, number> = { '00': 18, '01': 14, '02': 14, '11': 6, '13': 6, '15': 6, '17': 6 };
const VARIABLE_AIS = new Set(['10', '21', '30', '37', '240', '241', '400']);
const DL_ALIAS: Record<string, string> = { gtin: '01', lot: '10', ser: '21' };

export function parseGs1Date(yymmdd: string): string | undefined {
  if (!/^\d{6}$/.test(yymmdd)) return undefined;
  const year = 2000 + Number(yymmdd.slice(0, 2));
  const mm = Number(yymmdd.slice(2, 4));
  let dd = Number(yymmdd.slice(4, 6));
  if (mm < 1 || mm > 12) return undefined;
  const maxDay = new Date(Date.UTC(year, mm, 0)).getUTCDate();
  if (dd === 0) dd = maxDay;
  if (dd < 1 || dd > maxDay) return undefined;
  return `${year}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

function buildGs1Result(rawAis: Record<string, string>): Gs1ParsedData | null {
  if (Object.keys(rawAis).length === 0) return null;
  const result: Gs1ParsedData = { rawAis };
  const gtin = rawAis['01'] ?? rawAis['02'];
  if (gtin) result.gtin = gtin;
  if (rawAis['10']) result.batchLot = rawAis['10'];
  if (rawAis['11']) result.manufacturingDate = parseGs1Date(rawAis['11']) ?? rawAis['11'];
  if (rawAis['17']) result.expirationDate = parseGs1Date(rawAis['17']) ?? rawAis['17'];
  if (rawAis['21']) result.serialNumber = rawAis['21'];
  const qtyRaw = rawAis['30'] ?? rawAis['37'];
  if (qtyRaw && /^\d+$/.test(qtyRaw)) result.quantity = Number(qtyRaw);
  return result;
}

export function isGs1DigitalLink(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try { return /\/(?:01|gtin)\/\d{8,14}(?:\/|$)/i.test(new URL(trimmed).pathname); } catch { return false; }
}

export function parseGs1DigitalLink(rawUrl: string): Gs1ParsedData | null {
  if (!isGs1DigitalLink(rawUrl)) return null;
  try {
    const url = new URL(rawUrl.trim());
    const segs = url.pathname.split('/').filter(Boolean).map(s => decodeURIComponent(s));
    const rawAis: Record<string, string> = {};
    const startIdx = segs.findIndex((s, i) => (DL_ALIAS[s.toLowerCase()] ?? s) === '01' && i + 1 < segs.length && /^\d{8,14}$/.test(segs[i + 1]));
    if (startIdx < 0) return null;
    for (let i = startIdx; i < segs.length - 1; i += 2) {
      const ai = DL_ALIAS[segs[i].toLowerCase()] ?? segs[i];
      if (segs[i + 1] && (FIXED_AI_LENGTHS[ai] || VARIABLE_AIS.has(ai))) rawAis[ai] = segs[i + 1];
    }
    url.searchParams.forEach((value, key) => {
      const ai = DL_ALIAS[key.toLowerCase()] ?? key;
      if (value && (FIXED_AI_LENGTHS[ai] || VARIABLE_AIS.has(ai))) rawAis[ai] = value;
    });
    return buildGs1Result(rawAis);
  } catch {
    return null;
  }
}

export function isGs1ElementString(raw: string): boolean {
  const t = raw.trim();
  if (!t) return false;
  return SYMBOLOGY_PREFIX_RE.test(t)
    || /^\((?:00|01|02|10|11|17|21|30|37)\)/.test(t)
    || (t.includes(GS_CHAR) && /^(?:01\d{14}|02\d{14}|10|17\d{6}|21)/.test(t))
    || /^01\d{14}(?:10|11\d{6}|17\d{6}|21|30|37)/.test(t);
}

export function parseGs1ElementString(raw: string): Gs1ParsedData | null {
  const cleaned = raw.trim().replace(/<GS>/gi, GS_CHAR);
  if (!cleaned) return null;
  if (cleaned.startsWith('(') && /\(\d{2,4}\)/.test(cleaned)) {
    const rawAis: Record<string, string> = {};
    const re = /\((\d{2,4})\)([^()]+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(cleaned)) !== null) { if (m[2].trim()) rawAis[m[1]] = m[2].trim(); }
    return buildGs1Result(rawAis);
  }
  const hasPrefix = SYMBOLOGY_PREFIX_RE.test(cleaned);
  const body = cleaned.replace(SYMBOLOGY_PREFIX_RE, '');
  if (!hasPrefix && !isGs1ElementString(cleaned)) return null;

  const rawAis: Record<string, string> = {};
  let pos = 0;
  while (pos < body.length) {
    if (body[pos] === GS_CHAR) { pos++; continue; }
    const ai3 = body.slice(pos, pos + 3);
    const ai2 = body.slice(pos, pos + 2);
    if (FIXED_AI_LENGTHS[ai2]) {
      const len = FIXED_AI_LENGTHS[ai2];
      const val = body.slice(pos + 2, pos + 2 + len);
      if (val.length < len) break;
      rawAis[ai2] = val;
      pos += 2 + len;
      continue;
    }
    const varAi = VARIABLE_AIS.has(ai3) ? ai3 : VARIABLE_AIS.has(ai2) ? ai2 : '';
    if (!varAi) break;
    const valStart = pos + varAi.length;
    const gsIdx = body.indexOf(GS_CHAR, valStart);
    const val = body.slice(valStart, gsIdx >= 0 ? gsIdx : body.length);
    if (!val) break;
    rawAis[varAi] = val;
    pos = gsIdx >= 0 ? gsIdx + 1 : body.length;
  }
  return buildGs1Result(rawAis);
}

export function parseGs1Payload(raw: string): Gs1ParsedData | null {
  return isGs1DigitalLink(raw) ? parseGs1DigitalLink(raw) : parseGs1ElementString(raw);
}
