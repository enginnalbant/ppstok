/** Read-only data-quality validator for supplier (Cari) and product records (preserves Turkish UTF-8). */
import type { Cari, StokKarti } from '../../models';

export type DataQualityIssueKind =
  | 'empty_name'
  | 'repeated_characters'
  | 'test_like_name'
  | 'duplicate_name'
  | 'invalid_code'
  | 'encoding_corruption';

export interface DataQualityFinding {
  readonly entityType: 'supplier' | 'product';
  readonly recordId: string;
  readonly label: string;
  readonly kind: DataQualityIssueKind;
  readonly detail: string;
}

const REPEATED_CHAR_RE = /(.)\1{3,}/u;
const TEST_LIKE_RE = /\b(test|deneme|asdf|qwer|xxxx|dummy)\b/i;
const REPLACEMENT_CHAR_RE = /\uFFFD/;

export function auditSupplierDataQuality(suppliers: readonly Cari[]): DataQualityFinding[] {
  const findings: DataQualityFinding[] = [];
  const seen = new Map<string, string>();

  for (const c of suppliers) {
    const raw = c.name ?? '';
    const trimmed = raw.trim();
    if (!trimmed) {
      findings.push({ entityType: 'supplier', recordId: c.id, label: '(Boş)', kind: 'empty_name', detail: 'Tedarikçi adı boş.' });
      continue;
    }
    if (REPLACEMENT_CHAR_RE.test(trimmed)) {
      findings.push({ entityType: 'supplier', recordId: c.id, label: trimmed, kind: 'encoding_corruption', detail: 'UTF-8 bozulma karakteri () tespit edildi.' });
    }
    if (REPEATED_CHAR_RE.test(trimmed)) {
      findings.push({ entityType: 'supplier', recordId: c.id, label: trimmed, kind: 'repeated_characters', detail: 'Olağandışı tekrarlanan karakter dizisi tespit edildi.' });
    }
    if (TEST_LIKE_RE.test(trimmed)) {
      findings.push({ entityType: 'supplier', recordId: c.id, label: trimmed, kind: 'test_like_name', detail: 'Test/deneme kaydı şüphesi.' });
    }
    const norm = trimmed.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
    if (seen.has(norm)) {
      findings.push({ entityType: 'supplier', recordId: c.id, label: trimmed, kind: 'duplicate_name', detail: `Mükerrer tedarikçi adı (ilk kayıt: ${seen.get(norm)}).` });
    } else {
      seen.set(norm, c.id);
    }
  }
  return findings;
}

export function auditProductDataQuality(products: readonly StokKarti[]): DataQualityFinding[] {
  const findings: DataQualityFinding[] = [];
  for (const p of products) {
    const code = (p.productCode ?? '').trim();
    const name = (p.productName ?? '').trim();
    if (!code) findings.push({ entityType: 'product', recordId: p.id, label: name || p.id, kind: 'invalid_code', detail: 'Stok kodu boş.' });
    if (!name) findings.push({ entityType: 'product', recordId: p.id, label: code || p.id, kind: 'empty_name', detail: 'Ürün adı boş.' });
    if (REPLACEMENT_CHAR_RE.test(name)) findings.push({ entityType: 'product', recordId: p.id, label: name, kind: 'encoding_corruption', detail: 'UTF-8 bozulma karakteri ().' });
    if (REPEATED_CHAR_RE.test(name)) findings.push({ entityType: 'product', recordId: p.id, label: name, kind: 'repeated_characters', detail: 'Olağandışı tekrarlanan karakter dizisi.' });
  }
  return findings;
}
