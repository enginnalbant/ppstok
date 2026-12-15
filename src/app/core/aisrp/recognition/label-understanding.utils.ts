import type {
  BarcodeValidationResult,
  ExtractedLabelField,
  LabelFieldKey,
  LabelUnderstandingResult,
  QrIntelligenceResult
} from '../../../models';

export interface LabelUnderstandingOptions {
  barcodeData?: BarcodeValidationResult;
  qrData?: QrIntelligenceResult;
}

const TR_MAP: Record<string, string> = { İ: 'I', ı: 'I', Ş: 'S', ş: 'S', Ğ: 'G', ğ: 'G', Ü: 'U', ü: 'U', Ö: 'O', ö: 'O', Ç: 'C', ç: 'C' };
const toTrAsciiUpper = (s: string): string => s.replace(/[İıŞşĞğÜüÖöÇç]/g, ch => TR_MAP[ch] ?? ch).toUpperCase();

const BRAND_RE = /\b(SKF|FAG|NSK|NTN|INA|TIMKEN|SIEMENS|ABB|SCHNEIDER|BOSCH|FESTO|SMC|WURTH|NORM|CETIN|ORS|OMRON|EATON|PHOENIX|WAGO|HILTI)\b/;
const TR_ABBR: ReadonlyArray<readonly [RegExp, string, string, string]> = [
  [/\b(?:BMB|BOMBE)\b/, 'headType', 'Rounded Head (Bombe)', 'Bombe'],
  [/\b(?:BSL|BASLI)\b/, 'headStyle', 'Headed (Başlı)', 'Başlı'],
  [/\b(?:IMB|ALYAN|ALLEN)\b/, 'headType', 'Socket Head (İmbus)', 'İmbus'],
  [/\b(?:AKB|ALTIKOSE|HEX)\b/, 'headType', 'Hex Head (Altıköşe)', 'Altıköşe'],
  [/\b(?:HVS|HAVSA|CSK)\b/, 'headType', 'Countersunk (Havşa)', 'Havşa'],
  [/\b(?:VIDA|SCREW)\b/, 'productType', 'Screw', 'Vida'],
  [/\b(?:CIVATA|BOLT)\b/, 'productType', 'Bolt', 'Cıvata'],
  [/\b(?:SOMUN|NUT)\b/, 'productType', 'Nut', 'Somun'],
  [/\b(?:PUL|RONDELA|WASHER)\b/, 'productType', 'Washer', 'Pul'],
  [/\b(?:RULMAN|BRG|BEARING)\b/, 'productType', 'Bearing', 'Rulman']
];
const MATERIAL_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:PASLANMAZ|INOX|STAINLESS|A2-?70|A4-?80|A2|A4|304|316)\b/, 'Stainless Steel'],
  [/\b(?:CELIK|STEEL|8\.8|10\.9|12\.9)\b/, 'Steel'],
  [/\b(?:PIRINC|BRASS)\b/, 'Brass'],
  [/\b(?:ALUMINYUM|ALUMINUM|ALUMINIUM)\b/, 'Aluminum']
];
const SURFACE_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:ZN|ZINC|GALVANIZ(?:LI)?|CINKO)\b/, 'Zinc'],
  [/\b(?:SIYAH|BLACK|OXIDE|FOSFAT)\b/, 'Black Oxide'],
  [/\b(?:KROM|CHROME|NIKEL|NICKEL)\b/, 'Chrome']
];
const UNIT_MAP: Record<string, string> = {
  ADET: 'Adet', ADT: 'Adet', PCS: 'Adet', EA: 'Adet', KG: 'Kg', GR: 'Gr',
  MM: 'mm', CM: 'cm', MT: 'm', M: 'm', LT: 'Lt', KUTU: 'Kutu', PKT: 'Paket', PAKET: 'Paket'
};

function addField(
  fields: ExtractedLabelField[],
  field: LabelFieldKey,
  originalText: string,
  normalizedValue: string,
  confidence: number,
  method: ExtractedLabelField['method']
): void {
  if (!normalizedValue.trim()) return;
  fields.push({ field, originalText: originalText.trim(), normalizedValue: normalizedValue.trim(), confidence, method, validationStatus: 'pending' });
}

export function understandProductLabel(rawText: string, options: LabelUnderstandingOptions = {}): LabelUnderstandingResult {
  const text = rawText.replace(/\r/g, '\n').trim();
  const ascii = toTrAsciiUpper(text);
  const fields: ExtractedLabelField[] = [];
  const attributes: Record<string, string> = {};
  const trTokens: string[] = [];

  for (const [re, key, val, tr] of TR_ABBR) {
    if (re.test(ascii)) {
      attributes[key] = val;
      if (!trTokens.includes(tr)) trTokens.push(tr);
    }
  }

  const stockMatch = /(?:PRODUCT\s*(?:NO|NUMBER|CODE)(?:\s*\([^)]{1,36}\))?|(?:URUN|STOK)\s*KODU|KOD|SKU|CODE)\s*[:#-]?\s*([A-Z0-9][A-Z0-9._/-]{2,28})/.exec(ascii)
    ?? /\b(PP\d{3,12})\b/.exec(ascii)
    ?? /\b([A-Z]{2,5}-\d{3,6}(?:-[A-Z0-9]{1,6})?)\b/.exec(ascii);
  const stockCode = stockMatch?.[1] ?? options.qrData?.stockCode;
  if (stockCode) addField(fields, 'stockCode', stockMatch?.[0] ?? stockCode, stockCode, 0.9, stockMatch ? 'regex' : 'qr');

  const barcodeMatch = /(?:BARCODE|BARKOD)(?:\s*\([^)]{1,36}\))?\s*[:#-]?\s*([A-Z0-9][A-Z0-9._/-]{2,40})/.exec(ascii);
  const barcodeValue = barcodeMatch?.[1];
  if (barcodeValue) addField(fields, 'barcode', barcodeMatch![0], barcodeValue, 0.94, 'regex');

  const brandMatch = /(?:MARKA|BRAND)\s*[:#-]\s*([A-Z0-9 .-]{2,24})/.exec(ascii) ?? BRAND_RE.exec(ascii);
  const brand = brandMatch?.[1]?.trim();
  if (brand) addField(fields, 'brand', brandMatch![0], brand, 0.88, 'regex');

  const mpnMatch = /(?:MPN|P\/N|PART\s*NO|REF)\s*[:#-]?\s*([A-Z0-9][A-Z0-9._/-]{3,28})/.exec(ascii);
  const modelMatch = /\b(\d[A-Z]{1,3}\d{3,5}-[A-Z0-9]{3,6}-[A-Z0-9]{2,6}|\d{4,5}-[A-Z0-9]{1,4})\b/.exec(ascii);
  const model = modelMatch?.[1];
  const mpn = mpnMatch?.[1] ?? (model && model.length >= 10 ? model : undefined);
  if (mpn) addField(fields, 'mpn', mpnMatch?.[0] ?? mpn, mpn, 0.86, 'regex');
  if (model) addField(fields, 'model', modelMatch![0], model, 0.88, 'regex');

  const metricMatch = /\b(M\d{1,2})\s*[X×]\s*(\d{1,4}(?:[.,]\d+)?)\b/.exec(ascii);
  const tripleMatch = /\b(\d+(?:[.,]\d+)?)\s*[X×]\s*(\d+(?:[.,]\d+)?)\s*[X×]\s*(\d+(?:[.,]\d+)?)\s*(MM|CM|M)?\b/.exec(ascii);
  let dimensions: string | undefined;
  if (metricMatch) {
    const len = metricMatch[2].replace(',', '.');
    dimensions = `${metricMatch[1]}x${len}`;
    attributes['thread'] = metricMatch[1];
    attributes['length'] = `${len}mm`;
    addField(fields, 'dimensions', metricMatch[0], dimensions, 0.92, 'regex');
  } else if (tripleMatch) {
    const unitSuffix = tripleMatch[4] ? ` ${tripleMatch[4].toLowerCase()}` : '';
    dimensions = `${tripleMatch[1]} x ${tripleMatch[2]} x ${tripleMatch[3]}${unitSuffix}`;
    addField(fields, 'dimensions', tripleMatch[0], dimensions, 0.9, 'regex');
  }

  const matHit = MATERIAL_RULES.map(([re, norm]) => ({ m: re.exec(ascii), norm })).find(x => x.m);
  const material = matHit?.norm;
  if (material && matHit?.m) { attributes['material'] = material; addField(fields, 'material', matHit.m[0], material, 0.85, 'heuristic'); }

  const surfHit = SURFACE_RULES.map(([re, norm]) => ({ m: re.exec(ascii), norm })).find(x => x.m);
  const surface = surfHit?.norm;
  if (surface && surfHit?.m) { attributes['surface'] = surface; addField(fields, 'surface', surfHit.m[0], surface, 0.86, 'heuristic'); }

  const qtyMatch = /(?:QTY|MIKTAR|ADET|PAKET)\s*[:#-]?\s*(\d{1,6})\s*(ADET|ADT|PCS|KG|GR|MM|CM|MT|LT|KUTU|PKT|PAKET)?/.exec(ascii)
    ?? /\b(\d{1,6})\s*(ADET|ADT|PCS|KUTU|PKT|PAKET)\b/.exec(ascii);
  const packagingQty = qtyMatch ? Number(qtyMatch[1]) : options.barcodeData?.gs1?.quantity;
  if (packagingQty !== undefined && Number.isFinite(packagingQty)) {
    addField(fields, 'packagingQty', qtyMatch?.[0] ?? String(packagingQty), String(packagingQty), 0.84, qtyMatch ? 'regex' : 'gs1');
  }
  const unitTok = qtyMatch?.[2] ?? /\b(ADET|ADT|PCS|KG|GR|MM|CM|MT|LT|KUTU|PKT|PAKET)\b/.exec(ascii)?.[1];
  const unit = unitTok ? UNIT_MAP[unitTok] : undefined;
  if (unit && unitTok) addField(fields, 'unit', unitTok, unit, 0.82, 'regex');

  const batchMatch = /(?:LOT|BATCH|PARTI)\s*[:#-]?\s*([A-Z0-9._/-]{2,24})/.exec(ascii);
  const batchNumber = batchMatch?.[1] ?? options.barcodeData?.gs1?.batchLot;
  if (batchNumber) addField(fields, 'batchNumber', batchMatch?.[0] ?? batchNumber, batchNumber, 0.9, batchMatch ? 'regex' : 'gs1');

  const serialMatch = /(?:S\/N|SN|SERI)\s*[:#-]?\s*([A-Z0-9._/-]{2,24})/.exec(ascii);
  const serialNumber = serialMatch?.[1] ?? options.barcodeData?.gs1?.serialNumber;
  if (serialNumber) addField(fields, 'serialNumber', serialMatch?.[0] ?? serialNumber, serialNumber, 0.9, serialMatch ? 'regex' : 'gs1');

  const mfgMatch = /(?:MFG|URT|PROD)\s*[:#-]?\s*(\d{4}[-/.]\d{2}[-/.]\d{2}|\d{2}[-/.]\d{2}[-/.]\d{4})/.exec(ascii);
  const mfgDate = mfgMatch?.[1] ?? options.barcodeData?.gs1?.manufacturingDate;
  if (mfgDate) addField(fields, 'mfgDate', mfgMatch?.[0] ?? mfgDate, mfgDate, 0.88, mfgMatch ? 'regex' : 'gs1');

  const expMatch = /(?:EXP|SKT|BEST\s*BEFORE)\s*[:#-]?\s*(\d{4}[-/.]\d{2}[-/.]\d{2}|\d{2}[-/.]\d{2}[-/.]\d{4})/.exec(ascii);
  const expDate = expMatch?.[1] ?? options.barcodeData?.gs1?.expirationDate;
  if (expDate) addField(fields, 'expDate', expMatch?.[0] ?? expDate, expDate, 0.88, expMatch ? 'regex' : 'gs1');

  const lines = ascii.split('\n').map(line => line.replace(/^MODEL\s*:\s*/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const excludedTemplateLine = (line: string): boolean =>
    /PORT\s*PILATES|HIGH\s*QUALITY|HEALTHY\s*LIVING|KEMALPASA|SANAYI|TURKEY|TURKIYE/.test(line)
    || /^(?:MODEL|CLASS|SINIF|PRODUCT\s*NO|URUN\s*KODU|BARCODE|BARKOD|YEAR|YIL|GROSS\s*WEIGHT|BRUT\s*AGIRLIK|NET\s*WEIGHT|MADE\s*IN)\b/.test(line)
    || /^(?:WOOD|STEEL|202\d|\d{1,4}(?:[.,]\d+)?\s*KG)$/.test(line)
    || /^PP\d{3,12}$/.test(line)
    || /^(?:HIGH|QUALITY|HEALTHY|LIVING)$/.test(line);
  const modelLines = lines.filter(line => line.length >= 4 && !excludedTemplateLine(line));
  const explicitProductName = /^(?:MODEL|PRODUCT\s*NAME|STOK\s*ADI|URUN\s*ADI)\s*[:#-]\s*(.+)$/im.exec(text)?.[1]?.trim();
  const templateProductName = explicitProductName || (modelLines.length > 0 ? modelLines.join(' ') : undefined);
  const productName = explicitProductName ?? (trTokens.length > 0
    ? [trTokens.join(' '), dimensions, surface].filter(Boolean).join(' ')
    : templateProductName ?? lines.find(l => l.length >= 3));
  if (productName) addField(fields, 'productName', productName, productName, templateProductName ? 0.92 : 0.78, 'heuristic');

  if (options.barcodeData?.canonicalValue) {
    addField(fields, 'barcode', options.barcodeData.rawValue, options.barcodeData.canonicalValue, options.barcodeData.valid ? 0.98 : 0.3, 'barcode');
  }
  if (options.qrData?.rawValue) {
    addField(fields, 'qr', options.qrData.rawValue, options.qrData.stockCode ?? options.qrData.rawValue.trim(), options.qrData.valid ? 0.95 : 0.3, 'qr');
  }

  return {
    rawText, fields, stockCode, productName, barcodeValue, brand, mpn, model, dimensions, material, surface, unit,
    packagingQty, batchNumber, serialNumber, mfgDate, expDate,
    barcodeData: options.barcodeData, qrData: options.qrData,
    qualityScore: Math.min(1, Math.round((Math.min(fields.length, 6) / 6) * 100) / 100),
    attributes
  };
}
