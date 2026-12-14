import type { AisrpLocalCatalogEntry, ScanSessionRecord, StokKarti } from '../../../models';

export interface CatalogDeltaPayload {
  upserts: AisrpLocalCatalogEntry[];
  deletes: string[];
  cursor: string;
  syncedAt: string;
}

export interface OfflineQueuedOp {
  id: string;
  type: 'feedback' | 'session_sync' | 'alias_proposal';
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
}

export interface LocalSyncMeta {
  cursor: string | null;
  lastSyncedAt: string | null;
  version: number;
}

const DB_NAME = 'aisrp_local_catalog_v1';
const DB_VERSION = 1;
type StoreName = 'catalog' | 'sessions' | 'offline_ops' | 'meta';

export function toLocalCatalogEntry(
  product: StokKarti,
  aliases: string[] = [],
  updatedAt = new Date().toISOString()
): AisrpLocalCatalogEntry {
  return {
    productId: product.id, productCode: product.productCode, productName: product.productName,
    barcode: product.barcode, sku: product.sku, category: product.category, unit: product.unit,
    safetyStock: product.safetyStock, initialQty: product.initialQty, aliases: [...aliases], updatedAt
  };
}

export function applyCatalogDelta(
  current: ReadonlyMap<string, AisrpLocalCatalogEntry>,
  delta: CatalogDeltaPayload
): { next: Map<string, AisrpLocalCatalogEntry>; added: number; updated: number; removed: number } {
  const next = new Map(current);
  let added = 0;
  let updated = 0;
  let removed = 0;
  for (const id of delta.deletes) { if (next.delete(id)) removed++; }
  for (const entry of delta.upserts) {
    if (next.has(entry.productId)) updated++; else added++;
    next.set(entry.productId, entry);
  }
  return { next, added, updated, removed };
}

export function isLocalCatalogStale(
  lastSyncedAt: string | null,
  maxAgeMs = 15 * 60 * 1000,
  nowMs = Date.now()
): boolean {
  if (!lastSyncedAt) return true;
  const parsed = Date.parse(lastSyncedAt);
  return Number.isNaN(parsed) || nowMs - parsed > maxAgeMs;
}

export class AisrpLocalIndexStore {
  private db: IDBDatabase | null = null;
  private readonly memCatalog = new Map<string, AisrpLocalCatalogEntry>();
  private readonly memSessions = new Map<string, ScanSessionRecord>();
  private readonly memOps = new Map<string, OfflineQueuedOp>();
  private meta: LocalSyncMeta = { cursor: null, lastSyncedAt: null, version: DB_VERSION };
  private readonly dbName: string;

  constructor(dbName = DB_NAME) { this.dbName = dbName; }

  async init(): Promise<'indexeddb' | 'memory'> {
    if (typeof globalThis.indexedDB === 'undefined') return 'memory';
    if (this.db) return 'indexeddb';
    try {
      this.db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = globalThis.indexedDB.open(this.dbName, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('catalog')) db.createObjectStore('catalog', { keyPath: 'productId' });
          if (!db.objectStoreNames.contains('sessions')) db.createObjectStore('sessions', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('offline_ops')) db.createObjectStore('offline_ops', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return 'indexeddb';
    } catch {
      this.db = null;
      return 'memory';
    }
  }

  async putCatalogEntries(entries: readonly AisrpLocalCatalogEntry[]): Promise<void> {
    for (const entry of entries) this.memCatalog.set(entry.productId, entry);
    await this.writeTx('catalog', (s) => entries.forEach((e) => s.put(e)));
  }

  async getCatalogEntries(): Promise<AisrpLocalCatalogEntry[]> {
    return Array.from(this.memCatalog.values());
  }

  async applyDelta(delta: CatalogDeltaPayload): Promise<{ added: number; updated: number; removed: number }> {
    const res = applyCatalogDelta(this.memCatalog, delta);
    this.memCatalog.clear();
    res.next.forEach((v, k) => this.memCatalog.set(k, v));
    this.meta = { cursor: delta.cursor, lastSyncedAt: delta.syncedAt, version: DB_VERSION };
    await this.writeTx('catalog', (s) => {
      delta.deletes.forEach((id) => s.delete(id));
      delta.upserts.forEach((e) => s.put(e));
    });
    await this.writeTx('meta', (s) => s.put({ key: 'sync', ...this.meta }));
    return { added: res.added, updated: res.updated, removed: res.removed };
  }

  isStale(maxAgeMs = 15 * 60 * 1000, nowMs = Date.now()): boolean {
    return isLocalCatalogStale(this.meta.lastSyncedAt, maxAgeMs, nowMs);
  }

  getSyncMeta(): LocalSyncMeta { return { ...this.meta }; }

  async saveSession(session: ScanSessionRecord): Promise<void> {
    this.memSessions.set(session.id, session);
    await this.writeTx('sessions', (s) => s.put(session));
  }

  async getSession(sessionId: string): Promise<ScanSessionRecord | undefined> {
    return this.memSessions.get(sessionId);
  }

  async enqueueOfflineOp(op: OfflineQueuedOp): Promise<void> {
    this.memOps.set(op.id, op);
    await this.writeTx('offline_ops', (s) => s.put(op));
  }

  async getOfflineQueue(): Promise<OfflineQueuedOp[]> {
    return Array.from(this.memOps.values());
  }

  async drainOfflineOp(opId: string): Promise<boolean> {
    const deleted = this.memOps.delete(opId);
    if (deleted) await this.writeTx('offline_ops', (s) => s.delete(opId));
    return deleted;
  }

  private async writeTx(storeName: StoreName, fn: (store: IDBObjectStore) => void): Promise<void> {
    if (!this.db) return;
    await new Promise<void>((resolve, reject) => {
      const tx = this.db!.transaction(storeName, 'readwrite');
      fn(tx.objectStore(storeName));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
