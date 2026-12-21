import { Injectable, computed, signal } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import { filterActiveInventoryScope, resolveActiveInventoryScopeId } from '../domain/inventory-scope.utils';
import type {
  InventoryCounter, InventoryDomainEvent, InventoryLedgerEntry, InventorySettings,
  PartCategory, PurchaseQuotationComparison, StockItem, StockLocation, StockReceipt, SupplierPart, Warehouse
} from '../../models';
import {
  type AtomicWriteOperation,
  type InventoryCollectionName,
  batchDeleteChunks,
  commitAtomicOperations,
  deleteDocument,
  getCurrentAuthUid,
  saveDocument,
  testFirestoreConnection
} from './firestore-helpers';
import {
  type CollectionQuerySpec,
  fetchOwnerCollectionPage,
  mergeUniqueById,
  subscribeOwnerCollection
} from './firestore-pagination.utils';
import { INVENTORY_QUERY_SPECS, SCOPED_INVENTORY_COLLECTIONS } from './firestore-query-specs.utils';
import { type ReceiptTransactionContext, runAtomicReceiptTransaction } from './firestore-receipt-tx.utils';
import { LOCAL_SESSION_UID, subscribeLocalCollection } from './local-fallback-store.utils';

@Injectable({ providedIn: 'root' })
export class InventoryDbService {
  readonly partCategories = signal<PartCategory[]>([]);
  readonly warehouses = signal<Warehouse[]>([]);
  readonly stockLocations = signal<StockLocation[]>([]);
  readonly rawStockItems = signal<StockItem[]>([]);
  readonly supplierParts = signal<SupplierPart[]>([]);
  readonly purchaseQuotations = signal<PurchaseQuotationComparison[]>([]);
  readonly rawInventoryLedger = signal<InventoryLedgerEntry[]>([]);
  readonly rawInventoryEvents = signal<InventoryDomainEvent[]>([]);
  readonly inventorySettingsList = signal<InventorySettings[]>([]);
  readonly rawStockReceipts = signal<StockReceipt[]>([]);
  readonly inventoryCounters = signal<InventoryCounter[]>([]);
  readonly isConnected = signal<boolean>(true);
  readonly lastSyncError = signal<string | null>(null);
  readonly hasMore = signal<Partial<Record<InventoryCollectionName, boolean>>>({});
  readonly loadingMore = signal<Partial<Record<InventoryCollectionName, boolean>>>({});

  readonly activeInventoryScopeId = computed(() => resolveActiveInventoryScopeId(this.inventorySettingsList()));
  readonly stockItems = computed(() => filterActiveInventoryScope(this.rawStockItems(), this.activeInventoryScopeId()));
  readonly inventoryLedger = computed(() => filterActiveInventoryScope(this.rawInventoryLedger(), this.activeInventoryScopeId()));
  readonly inventoryEvents = computed(() => filterActiveInventoryScope(this.rawInventoryEvents(), this.activeInventoryScopeId()));
  readonly stockReceipts = computed(() => filterActiveInventoryScope(this.rawStockReceipts(), this.activeInventoryScopeId()));

  private activeUid: string | null = null;
  private operationalLoaded = false;
  private readonly unsubscribers = new Map<InventoryCollectionName, () => void>();
  private readonly cursors = new Map<InventoryCollectionName, QueryDocumentSnapshot | null>();
  private readonly extraPages = new Map<InventoryCollectionName, { id: string }[]>();

  private readonly signalMap = {
    partCategories: this.partCategories,
    warehouses: this.warehouses,
    stockLocations: this.stockLocations,
    stockItems: this.rawStockItems,
    supplierParts: this.supplierParts,
    purchaseQuotations: this.purchaseQuotations,
    inventoryLedger: this.rawInventoryLedger,
    inventoryEvents: this.rawInventoryEvents,
    inventorySettings: this.inventorySettingsList,
    stockReceipts: this.rawStockReceipts,
    inventoryCounters: this.inventoryCounters
  } as const;

  init(uid: string): void {
    if (!uid) return;
    if (this.activeUid === uid && this.unsubscribers.has('inventorySettings')) return;
    this.destroy();
    this.activeUid = uid;
    void testFirestoreConnection().then(ok => this.isConnected.set(ok));
    this.bindCollection('inventorySettings');
  }

  ensureOperationalLoaded(): void {
    if (!this.activeUid || this.operationalLoaded) return;
    this.operationalLoaded = true;
    const cols: InventoryCollectionName[] = [
      'partCategories', 'warehouses', 'stockLocations', 'stockItems', 'supplierParts',
      'purchaseQuotations', 'inventoryLedger', 'inventoryEvents', 'stockReceipts', 'inventoryCounters'
    ];
    for (const col of cols) this.bindCollection(col);
  }

  private buildSpec(col: InventoryCollectionName): CollectionQuerySpec {
    const base = INVENTORY_QUERY_SPECS[col];
    if (!SCOPED_INVENTORY_COLLECTIONS.has(col)) return base;
    return { ...base, extraWhere: [{ field: 'inventoryScopeId', value: this.activeInventoryScopeId() }] };
  }

  private bindCollection(col: InventoryCollectionName): void {
    const uid = this.activeUid;
    if (!uid || this.unsubscribers.has(col)) return;
    const target = this.signalMap[col] as ReturnType<typeof signal<{ id: string }[]>>;
    if (uid === LOCAL_SESSION_UID) {
      this.unsubscribers.set(col, subscribeLocalCollection<{ id: string }>(col, items => target.set(items)));
      return;
    }
    const spec = this.buildSpec(col);
    const liveProxy = new BehaviorSubject<{ id: string }[]>([]);
    const liveSub = liveProxy.subscribe(firstPage => {
      const extra = this.extraPages.get(col) ?? [];
      target.set(extra.length > 0 ? mergeUniqueById(firstPage, extra) : firstPage);
    });
    const unsub = subscribeOwnerCollection(
      col,
      uid,
      spec,
      liveProxy,
      meta => {
        if (!this.extraPages.has(col)) {
          this.cursors.set(col, meta.lastDoc);
          this.hasMore.update(prev => ({ ...prev, [col]: meta.hasMore }));
        }
      },
      err => { if (err) this.lastSyncError.set(err.message); }
    );
    this.unsubscribers.set(col, () => { unsub(); liveSub.unsubscribe(); });
  }

  async loadMore(col: InventoryCollectionName): Promise<number> {
    if (!this.activeUid || this.loadingMore()[col] || !this.hasMore()[col]) return 0;
    const cursor = this.cursors.get(col) ?? null;
    if (!cursor) return 0;
    this.loadingMore.update(prev => ({ ...prev, [col]: true }));
    try {
      const page = await fetchOwnerCollectionPage<{ id: string }>(col, this.buildSpec(col), cursor);
      const nextExtra = mergeUniqueById(this.extraPages.get(col) ?? [], page.items);
      this.extraPages.set(col, nextExtra);
      this.cursors.set(col, page.lastDoc);
      this.hasMore.update(prev => ({ ...prev, [col]: page.hasMore }));
      const target = this.signalMap[col] as ReturnType<typeof signal<{ id: string }[]>>;
      target.set(mergeUniqueById(target(), page.items));
      return page.items.length;
    } finally {
      this.loadingMore.update(prev => ({ ...prev, [col]: false }));
    }
  }

  destroy(): void {
    this.unsubscribers.forEach(fn => fn());
    this.unsubscribers.clear();
    this.cursors.clear();
    this.extraPages.clear();
    this.activeUid = null;
    this.operationalLoaded = false;
    this.hasMore.set({});
    this.loadingMore.set({});
    for (const sig of Object.values(this.signalMap)) (sig as ReturnType<typeof signal<unknown[]>>).set([]);
  }

  resolveUserSettingsDocId(): string {
    const uid = getCurrentAuthUid();
    return uid ? `${uid}_default` : 'default';
  }

  saveCategory(item: PartCategory): Promise<void> { return saveDocument('partCategories', item); }
  deleteCategory(id: string): Promise<void> { return deleteDocument('partCategories', id); }
  saveWarehouse(item: Warehouse): Promise<void> { return saveDocument('warehouses', item); }
  deleteWarehouse(id: string): Promise<void> { return deleteDocument('warehouses', id); }
  saveLocation(item: StockLocation): Promise<void> { return saveDocument('stockLocations', item); }
  deleteLocation(id: string): Promise<void> { return deleteDocument('stockLocations', id); }
  saveStockItem(item: StockItem): Promise<void> { return saveDocument('stockItems', item); }
  deleteStockItem(id: string): Promise<void> { return deleteDocument('stockItems', id); }
  deleteStockItems(ids: string[]): Promise<void> { return batchDeleteChunks('stockItems', ids); }
  saveSupplierPart(item: SupplierPart): Promise<void> { return saveDocument('supplierParts', item); }
  deleteSupplierPart(id: string): Promise<void> { return deleteDocument('supplierParts', id); }
  saveQuotation(item: PurchaseQuotationComparison): Promise<void> { return saveDocument('purchaseQuotations', item); }
  deleteQuotation(id: string): Promise<void> { return deleteDocument('purchaseQuotations', id); }
  appendLedger(entry: InventoryLedgerEntry): Promise<void> { return saveDocument('inventoryLedger', entry); }
  appendEvent(event: InventoryDomainEvent): Promise<void> { return saveDocument('inventoryEvents', event); }
  saveSettings(settings: InventorySettings): Promise<void> {
    return saveDocument('inventorySettings', { ...settings, id: this.resolveUserSettingsDocId() });
  }

  async commitAtomic(ops: AtomicWriteOperation[]): Promise<void> {
    try {
      this.lastSyncError.set(null);
      await commitAtomicOperations(ops);
    } catch (err) {
      this.lastSyncError.set(err instanceof Error ? err.message : String(err));
      throw err;
    }
  }

  async executeReceiptTx(ctx: ReceiptTransactionContext): Promise<number> {
    try {
      this.lastSyncError.set(null);
      return await runAtomicReceiptTransaction(ctx);
    } catch (err) {
      this.lastSyncError.set(err instanceof Error ? err.message : String(err));
      throw err;
    }
  }
}
