import { Injectable, computed, inject, signal } from '@angular/core';
import type { AtomicWriteOperation } from '../../../core/database/firestore-helpers';
import { createOutboxWriteOp, mapInventoryOperationToOutboxType } from '../../../core/outbox/outbox-event.builder';
import { AppStoreService } from '../../../core/state/app-store.service';
import type {
  InventoryOperationType,
  InventorySettings,
  PartCategory,
  StockLocation,
  Warehouse
} from '../../../models';
import { resolveScannedBarcode, type BarcodeResolutionResult } from '../engines/barcode-engine.utils';
import {
  DEFAULT_INVENTORY_SETTINGS,
  STARTER_CATEGORIES,
  STARTER_LOCATIONS,
  STARTER_WAREHOUSES
} from '../engines/inventory-defaults.utils';
import { planStockTransaction, type StockTransactionPlan } from '../engines/stock-tx-planner.utils';
import { InventoryEventBusService } from '../events/inventory-event-bus.service';

@Injectable({ providedIn: 'root' })
export class InventoryEngineService {
  readonly store = inject(AppStoreService);
  readonly eventBus = inject(InventoryEventBusService);

  readonly busy = signal<boolean>(false);
  readonly feedback = signal<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  readonly lastScanResult = signal<BarcodeResolutionResult | null>(null);
  private readonly localSettingsOverride = signal<InventorySettings | null>(null);

  readonly settings = computed<InventorySettings>(() => {
    const local = this.localSettingsOverride();
    if (local) return local;
    const list = this.store.invDb.inventorySettingsList();
    const userDocId = this.store.invDb.resolveUserSettingsDocId();
    const saved = list.find(s => s.id === userDocId) ?? list.find(s => s.id === 'default') ?? list[0];
    return saved ? { ...DEFAULT_INVENTORY_SETTINGS, ...saved } : DEFAULT_INVENTORY_SETTINGS;
  });

  readonly warehouses = computed<Warehouse[]>(() =>
    this.store.invDb.warehouses().length > 0 ? this.store.invDb.warehouses() : STARTER_WAREHOUSES
  );

  readonly locations = computed<StockLocation[]>(() =>
    this.store.invDb.stockLocations().length > 0 ? this.store.invDb.stockLocations() : STARTER_LOCATIONS
  );

  readonly categories = computed<PartCategory[]>(() =>
    this.store.invDb.partCategories().length > 0 ? this.store.invDb.partCategories() : STARTER_CATEGORIES
  );

  readonly isUsingDefaultStructure = computed<boolean>(() => this.store.invDb.warehouses().length === 0);

  notify(type: 'success' | 'error' | 'info', text: string): void {
    this.feedback.set({ type, text });
  }

  clearFeedback(): void {
    this.feedback.set(null);
  }

  async initializeStarterStructure(): Promise<void> {
    this.busy.set(true);
    try {
      const settingsId = this.store.invDb.resolveUserSettingsDocId();
      const uidPrefix = settingsId.endsWith('_default') ? `${settingsId.slice(0, 8)}_` : '';
      const scopeId = (raw: string) => (uidPrefix ? `${uidPrefix}${raw}` : raw);
      const ops: AtomicWriteOperation[] = [
        ...STARTER_WAREHOUSES.map(w => ({
          colName: 'warehouses' as const,
          id: scopeId(w.id),
          data: { ...w, id: scopeId(w.id) } as unknown as Record<string, unknown>
        })),
        ...STARTER_LOCATIONS.map(l => ({
          colName: 'stockLocations' as const,
          id: scopeId(l.id),
          data: { ...l, id: scopeId(l.id), warehouseId: scopeId(l.warehouseId) } as unknown as Record<string, unknown>
        })),
        ...STARTER_CATEGORIES.map(c => ({
          colName: 'partCategories' as const,
          id: scopeId(c.id),
          data: { ...c, id: scopeId(c.id) } as unknown as Record<string, unknown>
        })),
        {
          colName: 'inventorySettings',
          id: settingsId,
          data: { ...this.settings(), id: settingsId } as unknown as Record<string, unknown>
        }
      ];
      await this.store.invDb.commitAtomic(ops);
      this.notify('success', 'Varsayılan depolar, raf konumları ve kategoriler Firestore veritabanına kaydedildi.');
    } catch (err) {
      this.notify('error', `Kurulum hatası: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.busy.set(false);
    }
  }

  async executeStockOperation(params: {
    operationType: InventoryOperationType;
    partId: string;
    quantity: number;
    sourceLocationId?: string | null;
    destinationLocationId?: string | null;
    reason?: string;
    documentRef?: string;
    unitCost?: number;
    idempotencyKey?: string;
  }): Promise<StockTransactionPlan> {
    const part = this.store.stokKartlari().find(p => p.id === params.partId || p.productCode === params.partId);
    if (!part) {
      const msg = 'İşlem yapılacak ürün kartı bulunamadı.';
      this.notify('error', msg);
      return { ok: false, error: msg, upsertedStockItems: [], ledgerEntries: [], events: [] };
    }

    const locId = params.destinationLocationId || params.sourceLocationId || this.locations()[0]?.id || 'loc_wh1_a1';
    const destLoc = this.locations().find(l => l.id === locId);
    const srcLoc = params.sourceLocationId ? this.locations().find(l => l.id === params.sourceLocationId) : undefined;

    const plan = planStockTransaction(
      {
        operationType: params.operationType,
        part,
        quantity: Number(params.quantity),
        sourceLocationId: params.sourceLocationId || null,
        destinationLocationId: locId,
        warehouseId: srcLoc?.warehouseId || destLoc?.warehouseId || this.warehouses()[0]?.id || 'wh_merkez',
        destinationWarehouseId: destLoc?.warehouseId || this.warehouses()[0]?.id || 'wh_merkez',
        actor: this.settings().defaultActor || 'Envanter Yöneticisi',
        documentRef: params.documentRef,
        reason: params.reason,
        unitCost: params.unitCost,
        idempotencyKey: params.idempotencyKey
      },
      this.store.invDb.stockItems(),
      this.store.invDb.inventoryLedger(),
      this.settings()
    );

    if (!plan.ok || !plan.updatedPart) {
      this.notify('error', plan.error || 'Stok işlemi doğrulamadan geçemedi.');
      return plan;
    }

    this.busy.set(true);
    try {
      const ops: AtomicWriteOperation[] = [
        { colName: 'stoklar', id: plan.updatedPart.id, data: plan.updatedPart as unknown as Record<string, unknown> },
        ...plan.upsertedStockItems.map(si => ({ colName: 'stockItems' as const, id: si.id, data: si as unknown as Record<string, unknown> })),
        ...plan.ledgerEntries.map(le => ({ colName: 'inventoryLedger' as const, id: le.id, data: le as unknown as Record<string, unknown> })),
        ...plan.events.map(ev => ({ colName: 'inventoryEvents' as const, id: ev.id, data: ev as unknown as Record<string, unknown> }))
      ];
      if (plan.legacyMovement) {
        ops.push({ colName: 'stokHareketleri', id: plan.legacyMovement.id, data: plan.legacyMovement as unknown as Record<string, unknown> });
      }
      const primaryLedger = plan.ledgerEntries[0];
      if (primaryLedger) {
        ops.push(createOutboxWriteOp({
          eventType: mapInventoryOperationToOutboxType(params.operationType),
          aggregateType: 'StockMovement',
          aggregateId: primaryLedger.id,
          idempotencyKey: primaryLedger.idempotencyKey,
          correlationId: primaryLedger.transactionId,
          actor: primaryLedger.actor,
          occurredAt: primaryLedger.timestamp,
          payload: {
            partId: part.id, productCode: part.productCode, productName: part.productName,
            operationType: params.operationType, quantityDelta: primaryLedger.quantityDelta,
            previousQty: primaryLedger.previousQty, resultingQty: primaryLedger.resultingQty,
            sourceLocationId: params.sourceLocationId || null, destinationLocationId: locId,
            documentRef: params.documentRef || null
          }
        }));
      }
      await this.store.invDb.commitAtomic(ops);
      this.eventBus.emitMany(plan.events, false);
      this.notify('success', `${part.productCode}: ${params.operationType} kaydedildi. Güncel bakiye: ${plan.updatedPart.initialQty} ${part.unit}.`);
      return plan;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.notify('error', `Atomik kayıt başarısız (geri alındı): ${msg}`);
      return { ...plan, ok: false, error: msg };
    } finally {
      this.busy.set(false);
    }
  }

  async updateSettings(next: InventorySettings): Promise<void> {
    this.localSettingsOverride.set(next);
    await this.store.invDb.saveSettings(next);
    this.notify('success', 'Envanter ayarları ve pano düzeni kaydedildi.');
  }

  scanBarcode(raw: string): BarcodeResolutionResult {
    const res = resolveScannedBarcode(
      raw,
      this.store.stokKartlari(),
      this.locations(),
      this.store.invDb.stockItems(),
      this.settings().barcodePrefix
    );
    this.lastScanResult.set(res);
    this.notify(res.matched ? 'success' : 'info', res.summary);
    return res;
  }
}
