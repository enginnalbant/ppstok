import { Injectable, computed, signal } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { filterActiveInventoryScope, resolveActiveInventoryScopeId } from '../domain/inventory-scope.utils';
import type {
  InventoryCounter,
  InventoryDomainEvent,
  InventoryLedgerEntry,
  InventorySettings,
  PartCategory,
  PurchaseQuotationComparison,
  StockItem,
  StockLocation,
  StockReceipt,
  SupplierPart,
  Warehouse
} from '../../models';
import {
  type AtomicWriteOperation,
  batchDeleteChunks,
  commitAtomicOperations,
  deleteDocument,
  INVENTORY_ENGINE_COLLECTIONS,
  saveDocument,
  subscribeFirestoreCollection,
  testFirestoreConnection
} from './firestore-helpers';
import { type ReceiptTransactionContext, runAtomicReceiptTransaction } from './firestore-receipt-tx.utils';

@Injectable({ providedIn: 'root' })
export class InventoryDbService {
  private readonly subjects = {
    partCategories: new BehaviorSubject<PartCategory[]>([]),
    warehouses: new BehaviorSubject<Warehouse[]>([]),
    stockLocations: new BehaviorSubject<StockLocation[]>([]),
    stockItems: new BehaviorSubject<StockItem[]>([]),
    supplierParts: new BehaviorSubject<SupplierPart[]>([]),
    purchaseQuotations: new BehaviorSubject<PurchaseQuotationComparison[]>([]),
    inventoryLedger: new BehaviorSubject<InventoryLedgerEntry[]>([]),
    inventoryEvents: new BehaviorSubject<InventoryDomainEvent[]>([]),
    inventorySettings: new BehaviorSubject<InventorySettings[]>([]),
    stockReceipts: new BehaviorSubject<StockReceipt[]>([]),
    inventoryCounters: new BehaviorSubject<InventoryCounter[]>([])
  };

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

  /** Authoritative active inventory scope ID (idempotent, never unscoped). */
  readonly activeInventoryScopeId = computed(() => resolveActiveInventoryScopeId(this.inventorySettingsList()));

  /** Strictly active-scope operational inventory views (legacy records are never exposed here). */
  readonly stockItems = computed(() => filterActiveInventoryScope(this.rawStockItems(), this.activeInventoryScopeId()));
  readonly inventoryLedger = computed(() => filterActiveInventoryScope(this.rawInventoryLedger(), this.activeInventoryScopeId()));
  readonly inventoryEvents = computed(() => filterActiveInventoryScope(this.rawInventoryEvents(), this.activeInventoryScopeId()));
  readonly stockReceipts = computed(() => filterActiveInventoryScope(this.rawStockReceipts(), this.activeInventoryScopeId()));

  private unsubscribers: (() => void)[] = [];
  private initialized = false;

  init(): void {
    if (this.initialized) return;
    this.initialized = true;
    void testFirestoreConnection().then(ok => this.isConnected.set(ok));

    const bind = <T>(
      col: (typeof INVENTORY_ENGINE_COLLECTIONS)[number],
      subj: BehaviorSubject<T[]>,
      target: ReturnType<typeof signal<T[]>>
    ) => {
      const unsub = subscribeFirestoreCollection<T>(col, subj);
      const sub = subj.subscribe(items => target.set(items));
      this.unsubscribers.push(() => {
        unsub();
        sub.unsubscribe();
      });
    };

    bind('partCategories', this.subjects.partCategories, this.partCategories);
    bind('warehouses', this.subjects.warehouses, this.warehouses);
    bind('stockLocations', this.subjects.stockLocations, this.stockLocations);
    bind('stockItems', this.subjects.stockItems, this.rawStockItems);
    bind('supplierParts', this.subjects.supplierParts, this.supplierParts);
    bind('purchaseQuotations', this.subjects.purchaseQuotations, this.purchaseQuotations);
    bind('inventoryLedger', this.subjects.inventoryLedger, this.rawInventoryLedger);
    bind('inventoryEvents', this.subjects.inventoryEvents, this.rawInventoryEvents);
    bind('inventorySettings', this.subjects.inventorySettings, this.inventorySettingsList);
    bind('stockReceipts', this.subjects.stockReceipts, this.rawStockReceipts);
    bind('inventoryCounters', this.subjects.inventoryCounters, this.inventoryCounters);
  }

  destroy(): void {
    this.unsubscribers.forEach(fn => fn());
    this.unsubscribers = [];
    this.initialized = false;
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
  saveSettings(settings: InventorySettings): Promise<void> { return saveDocument('inventorySettings', settings); }

  async commitAtomic(ops: AtomicWriteOperation[]): Promise<void> {
    try {
      this.lastSyncError.set(null);
      await commitAtomicOperations(ops);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastSyncError.set(msg);
      throw err;
    }
  }

  async executeReceiptTx(ctx: ReceiptTransactionContext): Promise<number> {
    try {
      this.lastSyncError.set(null);
      return await runAtomicReceiptTransaction(ctx);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastSyncError.set(msg);
      throw err;
    }
  }
}
