import type { IdentifierScheme, ProductIdentifierRecord, StokKarti, VerificationStatus } from '../../../models';
import { normalizeBarcodeCanonical, normalizeProductName, normalizeSkuCanonical } from './normalizer.utils';

export interface IdentifierSeedEntry {
  productId: string;
  value: string;
  scheme?: IdentifierScheme;
  source?: ProductIdentifierRecord['source'];
  verificationStatus?: VerificationStatus;
  isPrimary?: boolean;
}

export interface IdentifierRegistryOptions {
  tenantId?: string;
  aliases?: IdentifierSeedEntry[];
  historicalCodes?: IdentifierSeedEntry[];
  packagingCodes?: IdentifierSeedEntry[];
  nowIso?: string;
}

export interface IdentifierUniquenessConflict {
  key: string;
  tenantId: string;
  scheme: IdentifierScheme;
  canonicalValue: string;
  productIds: string[];
}

export interface IdentifierRegistryBuildResult {
  records: ProductIdentifierRecord[];
  conflicts: IdentifierUniquenessConflict[];
}

const BARCODE_SCHEMES = new Set<IdentifierScheme>(['EAN', 'UPC', 'GTIN', 'PACKAGING']);
const AI_SOURCES = new Set<ProductIdentifierRecord['source']>(['ocr', 'label', 'image', 'camera']);

export function canonicalizeForScheme(scheme: IdentifierScheme, raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return BARCODE_SCHEMES.has(scheme) || /^\d+$/.test(trimmed)
    ? normalizeBarcodeCanonical(trimmed)
    : normalizeSkuCanonical(trimmed);
}

export function detectBarcodeScheme(raw: string): IdentifierScheme {
  const canonical = normalizeBarcodeCanonical(raw);
  if (/^\d{8}$/.test(canonical) || /^\d{13}$/.test(canonical)) return 'EAN';
  if (/^\d{12}$/.test(canonical)) return 'UPC';
  if (/^\d{14}$/.test(canonical)) return 'GTIN';
  return 'INTERNAL';
}

export function createPendingIdentifierAssociation(params: {
  tenantId: string;
  productId: string;
  scheme: IdentifierScheme;
  rawValue: string;
  source: ProductIdentifierRecord['source'];
  nowIso?: string;
}): ProductIdentifierRecord {
  const canonicalValue = canonicalizeForScheme(params.scheme, params.rawValue);
  return {
    id: `pid-${params.tenantId}-${params.productId}-${params.scheme}-${canonicalValue}`,
    tenantId: params.tenantId,
    productId: params.productId,
    scheme: params.scheme,
    rawValue: params.rawValue.trim(),
    canonicalValue,
    source: params.source,
    verificationStatus: 'pending',
    isPrimary: false,
    isActive: true,
    createdAt: params.nowIso ?? new Date().toISOString()
  };
}

export function validateActiveIdentifierUniqueness(
  records: readonly ProductIdentifierRecord[]
): IdentifierUniquenessConflict[] {
  const groups = new Map<string, { tenantId: string; scheme: IdentifierScheme; canonicalValue: string; ids: Set<string> }>();
  for (const rec of records) {
    if (!rec.isActive || !rec.canonicalValue) continue;
    const key = `${rec.tenantId}::${rec.scheme}::${rec.canonicalValue}`;
    const bucket = groups.get(key) ?? { tenantId: rec.tenantId, scheme: rec.scheme, canonicalValue: rec.canonicalValue, ids: new Set<string>() };
    bucket.ids.add(rec.productId);
    groups.set(key, bucket);
  }
  const conflicts: IdentifierUniquenessConflict[] = [];
  for (const [key, b] of groups.entries()) {
    if (b.ids.size > 1) {
      conflicts.push({ key, tenantId: b.tenantId, scheme: b.scheme, canonicalValue: b.canonicalValue, productIds: Array.from(b.ids) });
    }
  }
  return conflicts;
}

export function buildIdentifierRegistry(
  products: readonly StokKarti[],
  options: IdentifierRegistryOptions = {}
): IdentifierRegistryBuildResult {
  const tenantId = options.tenantId ?? 'default';
  const nowIso = options.nowIso ?? new Date().toISOString();
  const records: ProductIdentifierRecord[] = [];
  const seen = new Set<string>();

  const push = (
    productId: string, scheme: IdentifierScheme, rawValue: string | undefined,
    source: ProductIdentifierRecord['source'], status: VerificationStatus, isPrimary: boolean, canonicalOverride?: string
  ): void => {
    if (!rawValue?.trim()) return;
    const canonicalValue = canonicalOverride ?? canonicalizeForScheme(scheme, rawValue);
    const dedupeKey = `${tenantId}::${productId}::${scheme}::${canonicalValue}`;
    if (!canonicalValue || seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    const verificationStatus: VerificationStatus = AI_SOURCES.has(source) ? 'pending' : status;
    records.push({
      id: `pid-${tenantId}-${productId}-${scheme}-${canonicalValue}`,
      tenantId, productId, scheme, rawValue: rawValue.trim(), canonicalValue,
      source, verificationStatus, isPrimary, isActive: true, createdAt: nowIso
    });
  };

  for (const p of products) {
    if (p.barcode) push(p.id, detectBarcodeScheme(p.barcode), p.barcode, 'import', 'verified', true);
    if (p.productCode) push(p.id, 'INTERNAL', p.productCode, 'import', 'verified', true);
    if (p.productName) push(p.id, 'ALIAS', p.productName, 'import', 'verified', false, normalizeProductName(p.productName));
    if (p.sku) push(p.id, 'SKU', p.sku, 'import', 'verified', true);
    if (p.mpn) push(p.id, 'MPN', p.mpn, 'import', 'verified', false);
  }
  for (const a of options.aliases ?? []) {
    push(a.productId, a.scheme ?? 'ALIAS', a.value, a.source ?? 'manual', a.verificationStatus ?? 'pending', Boolean(a.isPrimary));
  }
  for (const h of options.historicalCodes ?? []) {
    push(h.productId, 'HISTORICAL', h.value, h.source ?? 'import', h.verificationStatus ?? 'verified', false);
  }
  for (const pkg of options.packagingCodes ?? []) {
    push(pkg.productId, 'PACKAGING', pkg.value, pkg.source ?? 'import', pkg.verificationStatus ?? 'verified', false);
  }
  return { records, conflicts: validateActiveIdentifierUniqueness(records) };
}

export function getProductIdentifiers(
  records: readonly ProductIdentifierRecord[],
  tenantId: string,
  productId: string
): ProductIdentifierRecord[] {
  return records.filter((r) => r.tenantId === tenantId && r.productId === productId && r.isActive);
}
