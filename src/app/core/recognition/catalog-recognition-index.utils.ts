import type { ConfirmedAliasEntry, StokKarti, SupplierPart } from '../../models';
import { normalizeBarcodeCanonical } from '../aisrp/identity/normalizer.utils';
import { compactCodePreservingChars, normalizeCodePreservingChars, normalizeTurkishSearchText } from './weighted-ocr-distance.utils';

export interface IndexedPartEntry {
  part: StokKarti;
  canonicalCode: string;
  compactCode: string;
  canonicalSku: string;
  canonicalMpn: string;
  normalizedBarcode: string;
  gtin14: string;
  nameTokens: string[];
  codeTrigrams: string[];
}

export interface CatalogRecognitionIndex {
  byId: Map<string, IndexedPartEntry>;
  byBarcode: Map<string, string[]>;
  byGtin14: Map<string, string[]>;
  byCode: Map<string, string[]>;
  byCompactCode: Map<string, string[]>;
  bySku: Map<string, string[]>;
  byMpn: Map<string, string[]>;
  byAlias: Map<string, ConfirmedAliasEntry[]>;
  bySupplierRef: Map<string, SupplierPart[]>;
  byCodeTrigram: Map<string, Set<string>>;
  byNameToken: Map<string, Set<string>>;
  version: number;
}

export function normalizeBarcodeKey(raw?: string): { canonical: string; gtin14: string } {
  const canonical = normalizeBarcodeCanonical(raw || '');
  if (!canonical) return { canonical: '', gtin14: '' };
  const gtin14 = /^\d{8,14}$/.test(canonical) ? canonical.padStart(14, '0') : '';
  return { canonical: canonical.toLowerCase(), gtin14 };
}

export function extractTrigrams(value: string): string[] {
  const clean = compactCodePreservingChars(value);
  if (clean.length < 3) return clean ? [clean] : [];
  const out = new Set<string>();
  for (let i = 0; i <= clean.length - 3; i++) out.add(clean.slice(i, i + 3));
  return Array.from(out);
}

function addToListMap<T>(map: Map<string, T[]>, key: string, value: T): void {
  if (!key) return;
  const list = map.get(key);
  if (list) { if (!list.includes(value)) list.push(value); } else map.set(key, [value]);
}

function removeFromListMap(map: Map<string, string[]>, key: string, id: string): void {
  if (!key) return;
  const list = map.get(key);
  if (!list) return;
  const next = list.filter(v => v !== id);
  if (next.length > 0) map.set(key, next); else map.delete(key);
}

function createIndexedEntry(part: StokKarti): IndexedPartEntry {
  const canonicalCode = normalizeCodePreservingChars(part.productCode);
  const compactCode = compactCodePreservingChars(part.productCode);
  const canonicalSku = normalizeCodePreservingChars(part.sku || '');
  const canonicalMpn = normalizeCodePreservingChars(part.mpn || '');
  const bc = normalizeBarcodeKey(part.barcode);
  const nameTokens = Array.from(new Set(normalizeTurkishSearchText(`${part.productName} ${part.specs ?? ''}`).split(' ').filter(t => t.length >= 2)));
  const codeTrigrams = Array.from(new Set([...extractTrigrams(canonicalCode), ...extractTrigrams(canonicalSku)]));
  return { part, canonicalCode, compactCode, canonicalSku, canonicalMpn, normalizedBarcode: bc.canonical, gtin14: bc.gtin14, nameTokens, codeTrigrams };
}

export function createEmptyCatalogIndex(): CatalogRecognitionIndex {
  return {
    byId: new Map(), byBarcode: new Map(), byGtin14: new Map(), byCode: new Map(),
    byCompactCode: new Map(), bySku: new Map(), byMpn: new Map(), byAlias: new Map(),
    bySupplierRef: new Map(), byCodeTrigram: new Map(), byNameToken: new Map(), version: 0
  };
}

export function removePartFromCatalogIndex(index: CatalogRecognitionIndex, partId: string): void {
  const prev = index.byId.get(partId);
  if (!prev) return;
  index.byId.delete(partId);
  removeFromListMap(index.byBarcode, prev.normalizedBarcode, partId);
  removeFromListMap(index.byGtin14, prev.gtin14, partId);
  removeFromListMap(index.byCode, prev.canonicalCode, partId);
  removeFromListMap(index.byCompactCode, prev.compactCode, partId);
  removeFromListMap(index.bySku, prev.canonicalSku, partId);
  removeFromListMap(index.byMpn, prev.canonicalMpn, partId);
  for (const tg of prev.codeTrigrams) {
    const set = index.byCodeTrigram.get(tg);
    if (set) { set.delete(partId); if (set.size === 0) index.byCodeTrigram.delete(tg); }
  }
  for (const tok of prev.nameTokens) {
    const set = index.byNameToken.get(tok);
    if (set) { set.delete(partId); if (set.size === 0) index.byNameToken.delete(tok); }
  }
  index.version++;
}

export function upsertPartInCatalogIndex(index: CatalogRecognitionIndex, part: StokKarti): void {
  if (index.byId.has(part.id)) removePartFromCatalogIndex(index, part.id);
  const entry = createIndexedEntry(part);
  index.byId.set(part.id, entry);
  addToListMap(index.byBarcode, entry.normalizedBarcode, part.id);
  addToListMap(index.byGtin14, entry.gtin14, part.id);
  addToListMap(index.byCode, entry.canonicalCode, part.id);
  addToListMap(index.byCompactCode, entry.compactCode, part.id);
  addToListMap(index.bySku, entry.canonicalSku, part.id);
  addToListMap(index.byMpn, entry.canonicalMpn, part.id);
  for (const tg of entry.codeTrigrams) {
    let set = index.byCodeTrigram.get(tg);
    if (!set) { set = new Set(); index.byCodeTrigram.set(tg, set); }
    set.add(part.id);
  }
  for (const tok of entry.nameTokens) {
    let set = index.byNameToken.get(tok);
    if (!set) { set = new Set(); index.byNameToken.set(tok, set); }
    set.add(part.id);
  }
  index.version++;
}

export function buildCatalogRecognitionIndex(
  parts: readonly StokKarti[],
  supplierParts: readonly SupplierPart[] = [],
  aliases: readonly ConfirmedAliasEntry[] = []
): CatalogRecognitionIndex {
  const index = createEmptyCatalogIndex();
  for (const p of parts) upsertPartInCatalogIndex(index, p);
  for (const sp of supplierParts) {
    const skuKey = normalizeCodePreservingChars(sp.supplierSku);
    if (!skuKey) continue;
    addToListMap(index.bySupplierRef, skuKey, sp);
    if (sp.cariId) addToListMap(index.bySupplierRef, `${sp.cariId}::${skuKey}`, sp);
  }
  for (const al of aliases) {
    const key = normalizeCodePreservingChars(al.normalizedValue || al.rawValue);
    if (key) addToListMap(index.byAlias, key, al);
  }
  return index;
}

export function lookupExactBarcodeIds(index: CatalogRecognitionIndex, rawBarcode: string): string[] {
  const { canonical, gtin14 } = normalizeBarcodeKey(rawBarcode);
  const ids = new Set<string>();
  if (canonical) for (const id of index.byBarcode.get(canonical) ?? []) ids.add(id);
  if (gtin14) for (const id of index.byGtin14.get(gtin14) ?? []) ids.add(id);
  return Array.from(ids);
}
