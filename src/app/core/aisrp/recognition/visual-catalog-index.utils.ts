/**
 * Multi-value Visual Catalog Index & Catalog Integrity Auditor (Sections 7.3 & 7.4).
 * Retains ALL candidate stock cards per normalized code/SKU/MPN/barcode (zero last-write-wins),
 * separates active vs archived items, and audits duplicate identifiers + metadata completeness.
 */
import type { StokKarti } from '../../../models';
import { isNonIdentifyingBarcode } from '../vision/barcopro-label-layout.utils';
import { canonicalSku } from './visual-signal-parser.utils';

export interface VisualCatalogIndex {
  readonly byPrimaryCode: Map<string, StokKarti[]>;
  readonly byCode: Map<string, StokKarti[]>;
  readonly byBarcode: Map<string, StokKarti[]>;
  readonly archivedByCode: Map<string, StokKarti[]>;
  readonly archivedByBarcode: Map<string, StokKarti[]>;
}

export interface CatalogIntegrityAudit {
  readonly duplicateActiveCodes: ReadonlyArray<{ key: string; partIds: readonly string[] }>;
  readonly duplicateActiveBarcodes: ReadonlyArray<{ key: string; partIds: readonly string[] }>;
  readonly missingBarcodeCount: number;
  readonly missingImageCount: number;
  readonly missingUnitCount: number;
}

export const gtin14Key = (v: string): string => (/^\d{8,14}$/.test(v) ? v.padStart(14, '0') : v);

function addMulti(map: Map<string, StokKarti[]>, key: string, item: StokKarti): void {
  if (!key) return;
  const list = map.get(key);
  if (!list) { map.set(key, [item]); return; }
  if (!list.some(p => p.id === item.id)) list.push(item);
}

export function uniquePartsById(items: readonly StokKarti[]): StokKarti[] {
  return [...new Map(items.map(p => [p.id, p])).values()];
}

function richnessScore(p: StokKarti): number {
  return (p.archived ? 0 : 100) + (p.initialQty > 0 ? 10 : 0) + (p.barcode ? 4 : 0) + (p.image ? 2 : 0) + (p.specs ? 1 : 0);
}

/** Collapses identical shadow DB copies (same canonical productCode + same normalized productName). */
export function deduplicateCanonicalParts(items: readonly StokKarti[]): StokKarti[] {
  const byId = uniquePartsById(items);
  if (byId.length <= 1) return byId;
  const bySig = new Map<string, StokKarti>();
  for (const p of byId) {
    const sig = `${canonicalSku(p.productCode)}::${(p.productName ?? '').trim().replace(/\s+/g, ' ').toUpperCase()}`;
    const prev = bySig.get(sig);
    if (!prev || richnessScore(p) > richnessScore(prev)) bySig.set(sig, p);
  }
  return [...bySig.values()];
}

const INDEX_CACHE = new WeakMap<readonly StokKarti[], VisualCatalogIndex>();

/** Katalog dizisi referansı değişmedikçe indeksi yeniden kurmaz (kare başına O(n) donmasını önler). */
export function buildVisualCatalogIndex(products: readonly StokKarti[]): VisualCatalogIndex {
  const hit = INDEX_CACHE.get(products);
  if (hit) return hit;
  const built = buildVisualCatalogIndexUncached(products);
  INDEX_CACHE.set(products, built);
  return built;
}

function buildVisualCatalogIndexUncached(products: readonly StokKarti[]): VisualCatalogIndex {
  const byPrimaryCode = new Map<string, StokKarti[]>();
  const byCode = new Map<string, StokKarti[]>();
  const byBarcode = new Map<string, StokKarti[]>();
  const archivedByCode = new Map<string, StokKarti[]>();
  const archivedByBarcode = new Map<string, StokKarti[]>();

  for (const p of products) {
    const codeTarget = p.archived ? archivedByCode : byCode;
    const bcTarget = p.archived ? archivedByBarcode : byBarcode;
    if (p.productCode) {
      const pc = canonicalSku(p.productCode);
      if (!p.archived) addMulti(byPrimaryCode, pc, p);
      addMulti(codeTarget, pc, p);
    }
    if (p.sku) addMulti(codeTarget, canonicalSku(p.sku), p);
    if (p.mpn) addMulti(codeTarget, canonicalSku(p.mpn), p);
    if (p.barcode && !isNonIdentifyingBarcode(p.barcode)) {
      const bc = canonicalSku(p.barcode);
      addMulti(bcTarget, bc, p);
      addMulti(bcTarget, gtin14Key(bc), p);
    }
  }
  return { byPrimaryCode, byCode, byBarcode, archivedByCode, archivedByBarcode };
}

export function auditCatalogIdentifierDuplicates(products: readonly StokKarti[]): CatalogIntegrityAudit {
  const idx = buildVisualCatalogIndex(products);
  const duplicateActiveCodes: Array<{ key: string; partIds: string[] }> = [];
  const duplicateActiveBarcodes: Array<{ key: string; partIds: string[] }> = [];

  for (const [key, list] of idx.byCode) {
    if (list.length > 1) duplicateActiveCodes.push({ key, partIds: list.map(p => p.id) });
  }
  const seenBc = new Set<string>();
  for (const [key, list] of idx.byBarcode) {
    if (list.length > 1) {
      const sig = list.map(p => p.id).sort().join(',');
      if (!seenBc.has(sig)) { seenBc.add(sig); duplicateActiveBarcodes.push({ key, partIds: list.map(p => p.id) }); }
    }
  }

  let missingBarcodeCount = 0; let missingImageCount = 0; let missingUnitCount = 0;
  for (const p of products) {
    if (p.archived) continue;
    if (!p.barcode || isNonIdentifyingBarcode(p.barcode)) missingBarcodeCount++;
    if (!p.image) missingImageCount++;
    if (!p.unit?.trim()) missingUnitCount++;
  }
  return { duplicateActiveCodes, duplicateActiveBarcodes, missingBarcodeCount, missingImageCount, missingUnitCount };
}
