/**
 * Authoritative Active Inventory Scope Enforcement Utilities.
 * Enforces explicit scope membership (`inventoryScopeId`) so legacy stock records
 * and movements remain 100% untouched in the database while active operational screens,
 * valuations, reports, exports, and searches operate exclusively on the new scope.
 */

export const DEFAULT_ACTIVE_INVENTORY_SCOPE_ID = 'scope_camera_2026_v1';
export const INVENTORY_CACHE_VERSION = 'v2-scope-camera-2026';

export interface InventoryScopedRecord {
  readonly inventoryScopeId?: string;
}

/**
 * Resolves the authoritative active inventory scope ID idempotently.
 * Never returns an empty or unscoped value; falls back to DEFAULT_ACTIVE_INVENTORY_SCOPE_ID.
 */
export function resolveActiveInventoryScopeId(
  settingsList?: ReadonlyArray<{ activeInventoryScopeId?: string }> | null
): string {
  const persisted = settingsList?.[0]?.activeInventoryScopeId?.trim();
  return persisted && persisted.length > 0 ? persisted : DEFAULT_ACTIVE_INVENTORY_SCOPE_ID;
}

/**
 * Explicit membership check. Never relies on creation timestamps alone so backdated
 * entries, imports, or retries cannot mix legacy and active inventory.
 */
export function isInActiveInventoryScope(
  record: InventoryScopedRecord | null | undefined,
  activeScopeId: string
): boolean {
  if (!record || !activeScopeId) return false;
  return record.inventoryScopeId === activeScopeId;
}

/** Filters any collection strictly to records belonging to the active inventory scope. */
export function filterActiveInventoryScope<T extends InventoryScopedRecord>(
  records: readonly T[],
  activeScopeId: string
): T[] {
  if (!activeScopeId) return [];
  return records.filter(r => r.inventoryScopeId === activeScopeId);
}

/**
 * Guards operational write paths against mutating or adding movements to legacy stock.
 * Throws if an existing record does not belong to the active inventory scope.
 */
export function assertWritableInActiveScope(
  existingRecord: InventoryScopedRecord | null | undefined,
  activeScopeId: string,
  entityLabel = 'Stok kaydı'
): void {
  if (!existingRecord) return;
  if (existingRecord.inventoryScopeId !== activeScopeId) {
    throw new Error(
      `${entityLabel} eski (legacy) envanter kapsamına ait — korumalı kayıt değiştirilemez. Yeni aktif kapsamda taze giriş oluşturun.`
    );
  }
}

/**
 * Generates a brand-new, collision-free document ID for a fresh active-scope stock card
 * so reusing a legacy product code or barcode NEVER overwrites the legacy Firestore row.
 */
export function buildFreshActivePartId(activeScopeId: string, productCode: string, uid: string): string {
  const safeScope = activeScopeId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'active';
  const safeCode = productCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24) || 'ITEM';
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || String(Date.now());
  return `st_${safeScope}_${safeCode}_${safeUid}`;
}
