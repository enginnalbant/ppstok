import type { StokKarti, SupplierPart } from '../../models';
import { validateBarcode } from '../aisrp/recognition/barcode-validator.utils';
import { normalizeBarcodeKey } from './catalog-recognition-index.utils';
import { normalizeCodePreservingChars } from './weighted-ocr-distance.utils';

export interface CatalogDuplicateGroup {
  key: string;
  kind: 'duplicate_barcode' | 'duplicate_product_code' | 'duplicate_supplier_ref';
  partIds: string[];
  productCodes: string[];
}

export interface CatalogRecognitionAuditReport {
  totalProducts: number;
  activeProducts: number;
  archivedProducts: number;
  productsWithBarcode: number;
  productsWithoutBarcode: number;
  barcodeCoveragePct: number;
  invalidBarcodes: Array<{ partId: string; productCode: string; barcode: string; reason: string }>;
  duplicateBarcodes: CatalogDuplicateGroup[];
  duplicateProductCodes: CatalogDuplicateGroup[];
  duplicateSupplierRefs: CatalogDuplicateGroup[];
  categoryCoverage: Array<{ category: string; total: number; withBarcode: number; coveragePct: number }>;
}

/**
 * Audits catalog barcode coverage, invalid GTINs, duplicate product codes, duplicate barcodes,
 * and conflicting supplier cross-references without ever auto-merging records.
 */
export function auditCatalogRecognitionQuality(
  parts: readonly StokKarti[],
  supplierParts: readonly SupplierPart[] = []
): CatalogRecognitionAuditReport {
  const active = parts.filter(p => !p.archived);
  const archivedCount = parts.length - active.length;
  let withBarcode = 0;

  const barcodeGroups = new Map<string, StokKarti[]>();
  const codeGroups = new Map<string, StokKarti[]>();
  const categoryStats = new Map<string, { total: number; withBarcode: number }>();
  const invalidBarcodes: CatalogRecognitionAuditReport['invalidBarcodes'] = [];

  for (const part of active) {
    const cat = part.category?.trim() || 'Genel';
    const stat = categoryStats.get(cat) ?? { total: 0, withBarcode: 0 };
    stat.total++;

    const codeKey = normalizeCodePreservingChars(part.productCode);
    if (codeKey) {
      const list = codeGroups.get(codeKey) ?? [];
      list.push(part);
      codeGroups.set(codeKey, list);
    }

    const rawBc = (part.barcode || '').trim();
    if (rawBc) {
      withBarcode++;
      stat.withBarcode++;
      const { canonical, gtin14 } = normalizeBarcodeKey(rawBc);
      const groupKey = gtin14 || canonical;
      if (groupKey) {
        const list = barcodeGroups.get(groupKey) ?? [];
        list.push(part);
        barcodeGroups.set(groupKey, list);
      }
      if (/^\d{8}$|^\d{12,14}$/.test(rawBc)) {
        const v = validateBarcode(rawBc);
        if (!v.valid) {
          invalidBarcodes.push({
            partId: part.id, productCode: part.productCode, barcode: rawBc,
            reason: v.reason || 'Geçersiz GTIN kontrol basamağı'
          });
        }
      }
    }
    categoryStats.set(cat, stat);
  }

  const duplicateBarcodes: CatalogDuplicateGroup[] = [];
  for (const [key, list] of barcodeGroups.entries()) {
    if (list.length > 1) {
      duplicateBarcodes.push({ key, kind: 'duplicate_barcode', partIds: list.map(p => p.id), productCodes: list.map(p => p.productCode) });
    }
  }

  const duplicateProductCodes: CatalogDuplicateGroup[] = [];
  for (const [key, list] of codeGroups.entries()) {
    if (list.length > 1) {
      duplicateProductCodes.push({ key, kind: 'duplicate_product_code', partIds: list.map(p => p.id), productCodes: list.map(p => p.productCode) });
    }
  }

  const supplierMap = new Map<string, Set<string>>();
  for (const sp of supplierParts) {
    const key = `${sp.cariId}::${normalizeCodePreservingChars(sp.supplierSku)}`;
    const set = supplierMap.get(key) ?? new Set<string>();
    set.add(sp.partId);
    supplierMap.set(key, set);
  }
  const duplicateSupplierRefs: CatalogDuplicateGroup[] = [];
  for (const [key, partSet] of supplierMap.entries()) {
    if (partSet.size > 1) {
      duplicateSupplierRefs.push({ key, kind: 'duplicate_supplier_ref', partIds: Array.from(partSet), productCodes: [] });
    }
  }

  const categoryCoverage = Array.from(categoryStats.entries())
    .map(([category, s]) => ({
      category, total: s.total, withBarcode: s.withBarcode,
      coveragePct: s.total > 0 ? Math.round((s.withBarcode / s.total) * 100) : 0
    }))
    .sort((a, b) => b.total - a.total);

  return {
    totalProducts: parts.length,
    activeProducts: active.length,
    archivedProducts: archivedCount,
    productsWithBarcode: withBarcode,
    productsWithoutBarcode: active.length - withBarcode,
    barcodeCoveragePct: active.length > 0 ? Math.round((withBarcode / active.length) * 100) : 0,
    invalidBarcodes,
    duplicateBarcodes,
    duplicateProductCodes,
    duplicateSupplierRefs,
    categoryCoverage
  };
}
