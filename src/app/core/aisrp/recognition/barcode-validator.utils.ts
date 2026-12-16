import type { BarcodeSymbology, BarcodeValidationResult } from '../../../models';
import { wasmValidateGtinChecksum } from '../../wasm/wasm-aisrp';
import { isGs1ElementString, parseGs1ElementString } from './gs1-parser.utils';

const HINT_MAP: Record<string, BarcodeSymbology> = {
  ean_8: 'EAN_8', ean8: 'EAN_8', ean_13: 'EAN_13', ean13: 'EAN_13',
  upc_a: 'UPC_A', upca: 'UPC_A', upc_e: 'UPC_E', upce: 'UPC_E',
  code_128: 'CODE_128', code128: 'CODE_128', code_39: 'CODE_39', code39: 'CODE_39',
  itf: 'ITF', itf_14: 'ITF_14', itf14: 'ITF_14',
  gs1_128: 'GS1_128', gs1128: 'GS1_128', gs1_datamatrix: 'GS1_DATAMATRIX',
  data_matrix: 'DATA_MATRIX', datamatrix: 'DATA_MATRIX',
  qr_code: 'QR_CODE', qrcode: 'QR_CODE', qr: 'QR_CODE',
  pdf417: 'PDF417', pdf_417: 'PDF417', aztec: 'AZTEC'
};

const GTIN_LENGTHS: Partial<Record<BarcodeSymbology, number>> = {
  EAN_8: 8,
  UPC_A: 12,
  EAN_13: 13,
  ITF_14: 14
};

export function computeGtinCheckDigit(payloadDigits: string): number {
  let sum = 0;
  for (let i = payloadDigits.length - 1, pos = 0; i >= 0; i--, pos++) {
    sum += (payloadDigits.charCodeAt(i) - 48) * (pos % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

export function validateGtinCheckDigit(code: string): boolean {
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const wasmOk = wasmValidateGtinChecksum(code);
  if (wasmOk !== null) return wasmOk;
  return code.charCodeAt(code.length - 1) - 48 === computeGtinCheckDigit(code.slice(0, -1));
}

export function expandUpcEToUpcA(upce: string): string | null {
  if (!/^[01]\d{7}$/.test(upce)) return null;
  const [ns, d1, d2, d3, d4, d5, d6, chk] = upce;
  if (d6 === '0' || d6 === '1' || d6 === '2') return `${ns}${d1}${d2}${d6}0000${d3}${d4}${d5}${chk}`;
  if (d6 === '3') return `${ns}${d1}${d2}${d3}00000${d4}${d5}${chk}`;
  if (d6 === '4') return `${ns}${d1}${d2}${d3}${d4}00000${d5}${chk}`;
  return `${ns}${d1}${d2}${d3}${d4}${d5}0000${d6}${chk}`;
}

export function normalizeSymbologyHint(hint?: BarcodeSymbology | string): BarcodeSymbology {
  if (!hint) return 'UNKNOWN';
  return HINT_MAP[hint.trim().toLowerCase().replace(/[\s-]+/g, '_')] ?? 'UNKNOWN';
}

export function detectBarcodeSymbology(raw: string, formatHint?: BarcodeSymbology | string): BarcodeSymbology {
  const canonical = raw.trim();
  const hinted = normalizeSymbologyHint(formatHint);
  if (!canonical) return hinted;
  if (canonical.startsWith(']d2')) return 'GS1_DATAMATRIX';
  if (canonical.startsWith(']C1')) return 'GS1_128';
  if (hinted === 'DATA_MATRIX' && isGs1ElementString(canonical)) return 'GS1_DATAMATRIX';
  if ((hinted === 'CODE_128' || hinted === 'UNKNOWN') && isGs1ElementString(canonical)) return 'GS1_128';
  if (hinted !== 'UNKNOWN') return hinted === 'ITF' && /^\d{14}$/.test(canonical) ? 'ITF_14' : hinted;
  if (/^\d{8}$/.test(canonical)) return 'EAN_8';
  if (/^\d{12}$/.test(canonical)) return 'UPC_A';
  if (/^\d{13}$/.test(canonical)) return 'EAN_13';
  if (/^\d{14}$/.test(canonical)) return 'ITF_14';
  if (/^https?:\/\//i.test(canonical) || canonical.startsWith('{')) return 'QR_CODE';
  if (/^\*?[0-9A-Z \-.$/+%]+\*?$/.test(canonical) && canonical.length <= 43) return 'CODE_39';
  return /^[\x20-\x7E\u001d]+$/.test(canonical) ? 'CODE_128' : 'UNKNOWN';
}

export function validateBarcode(rawValue: string, formatHint?: BarcodeSymbology | string): BarcodeValidationResult {
  const canonical = rawValue.trim();
  const symbology = detectBarcodeSymbology(canonical, formatHint);
  if (!canonical) {
    return { valid: false, symbology, rawValue, canonicalValue: '', checkDigitValid: false, reason: 'Empty barcode' };
  }

  const gtinLen = GTIN_LENGTHS[symbology];
  if (gtinLen !== undefined) {
    if (canonical.length !== gtinLen || !/^\d+$/.test(canonical)) {
      return { valid: false, symbology, rawValue, canonicalValue: canonical, checkDigitValid: false, reason: `${symbology} requires ${gtinLen} digits` };
    }
    const ok = validateGtinCheckDigit(canonical);
    return { valid: ok, symbology, rawValue, canonicalValue: canonical, checkDigitValid: ok, reason: ok ? undefined : `Invalid Mod-10 check digit for ${symbology}` };
  }

  if (symbology === 'UPC_E') {
    const expanded = expandUpcEToUpcA(canonical);
    const ok = expanded !== null && validateGtinCheckDigit(expanded);
    return { valid: ok, symbology, rawValue, canonicalValue: canonical, checkDigitValid: ok, reason: ok ? undefined : 'Invalid UPC-E format or check digit' };
  }

  if (symbology === 'GS1_128' || symbology === 'GS1_DATAMATRIX') {
    const gs1 = parseGs1ElementString(canonical);
    if (!gs1) return { valid: false, symbology, rawValue, canonicalValue: canonical, checkDigitValid: false, reason: 'Invalid GS1 structure' };
    const ok = gs1.gtin ? validateGtinCheckDigit(gs1.gtin) : true;
    return { valid: ok, symbology, rawValue, canonicalValue: canonical, checkDigitValid: ok, gs1, reason: ok ? undefined : 'Invalid GS1 AI(01) GTIN check digit' };
  }

  if (symbology === 'ITF') {
    const ok = /^\d{6,}$/.test(canonical) && canonical.length % 2 === 0;
    return { valid: ok, symbology, rawValue, canonicalValue: canonical, checkDigitValid: ok, reason: ok ? undefined : 'ITF requires even digit count >= 6' };
  }

  if (symbology === 'CODE_39') {
    const stripped = canonical.replace(/^\*|\*$/g, '');
    const ok = stripped.length > 0 && /^[0-9A-Z \-.$/+%]+$/.test(stripped);
    return { valid: ok, symbology, rawValue, canonicalValue: stripped, checkDigitValid: ok, reason: ok ? undefined : 'Invalid Code 39 charset' };
  }

  const ok = symbology !== 'UNKNOWN' && canonical.length > 0;
  return { valid: ok, symbology, rawValue, canonicalValue: canonical, checkDigitValid: ok, reason: ok ? undefined : 'Unsupported symbology' };
}
