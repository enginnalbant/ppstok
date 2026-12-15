import { normalizeBarcodeCanonical } from '../../../core/aisrp/identity/normalizer.utils';

/**
 * Normalizes a barcode for equality comparison:
 * - Standard pure-numeric barcodes (8..14 digits: EAN-8, UPC-E, UPC-A, EAN-13, GTIN-14)
 *   are left-padded to 14 digits so 12-digit UPC-A matches 0-prefixed 13-digit EAN-13.
 * - Alphanumeric codes (Code128, INV-PA-..., SKUs) keep exact case-insensitive matching.
 */
export function normalizeBarcodeForMatch(raw: string): string {
  const canonical = normalizeBarcodeCanonical(raw || '');
  if (!canonical) return '';
  if (/^\d{8,14}$/.test(canonical)) {
    return canonical.padStart(14, '0');
  }
  return canonical.toLowerCase();
}

export function barcodesMatchNormalized(a?: string, b?: string): boolean {
  const na = normalizeBarcodeForMatch(a || '');
  const nb = normalizeBarcodeForMatch(b || '');
  return Boolean(na && nb && na === nb);
}
