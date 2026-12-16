/**
 * Authoritative Atomic Quick-Receipt Planner for AISRP Single-Scan Popup & Multi-Scan Batch Operations.
 * Produces atomic Firestore operations matching stock-receipt-planner.utils.ts across:
 * stockReceipts, stoklar, stockItems, inventoryLedger, stokHareketleri, inventoryEvents, and outbox.
 */
import type { AtomicWriteOperation } from '../../database/firestore-helpers';
import {
  assertWritableInActiveScope,
  DEFAULT_ACTIVE_INVENTORY_SCOPE_ID,
} from '../../domain/inventory-scope.utils';
import { createOutboxWriteOp, mapInventoryOperationToOutboxType } from '../../outbox/outbox-event.builder';
import type {
  InventoryDomainEvent, InventoryLedgerEntry, InventoryOperationType,
  StockItem, StockReceipt, StockReceiptLine, StokHareketi, StokKarti,
} from '../../../models';

export interface QuickReceiptDraftLine {
  readonly partId: string;
  readonly quantity: number;
  readonly unitCost?: number;
}

export interface BuildAtomicQuickReceiptParams {
  readonly receiptId: string;
  readonly receiptNumber: string;
  readonly type: 'Giriş' | 'Çıkış' | 'Düzeltme';
  readonly drafts: readonly QuickReceiptDraftLine[];
  readonly description: string;
  readonly idempotencyKey: string;
  readonly nowIso: string;
  readonly actor: string;
  readonly allowNegativeStock: boolean;
  readonly barcodePrefix: string;
  readonly defaultWarehouseId: string;
  readonly defaultLocationId: string;
  readonly inventoryScopeId?: string;
  readonly liveParts: ReadonlyMap<string, StokKarti>;
  readonly referenceParts?: ReadonlyMap<string, StokKarti>;
  readonly liveStockItems: ReadonlyMap<string, StockItem>;
  readonly existingLedger: readonly InventoryLedgerEntry[];
}

export interface BuiltAtomicQuickReceipt {
  readonly receipt: StockReceipt;
  readonly ops: AtomicWriteOperation[];
  readonly updatedParts: StokKarti[];
  readonly events: InventoryDomainEvent[];
}

export function formatAisrpReceiptNumber(year: number, seq: number): string {
  return `FS-${year}-${String(Math.max(1, seq)).padStart(5, '0')}`;
}

export function buildAtomicQuickReceiptOps(params: BuildAtomicQuickReceiptParams): BuiltAtomicQuickReceipt {
  if (params.drafts.length === 0) throw new Error('İşlem için en az bir doğrulanmış ürün gereklidir.');
  const scopeId = params.inventoryScopeId?.trim() || DEFAULT_ACTIVE_INVENTORY_SCOPE_ID;
  const opType: InventoryOperationType = params.type === 'Giriş' ? 'RECEIVE' : params.type === 'Çıkış' ? 'ISSUE' : 'ADJUST';
  const dateOnly = params.nowIso.slice(0, 10);
  const displayDateTime = `${dateOnly.split('-').reverse().join('.')} ${params.nowIso.slice(11, 16)}`;

  const lines: StockReceiptLine[] = [];
  const updatedParts: StokKarti[] = [];
  const events: InventoryDomainEvent[] = [];
  const ops: AtomicWriteOperation[] = [];
  let totalQty = 0;

  params.drafts.forEach((draft, idx) => {
    const liveHit = params.liveParts.get(draft.partId);
    if (liveHit && liveHit.inventoryScopeId && liveHit.inventoryScopeId !== scopeId) {
      assertWritableInActiveScope(liveHit, scopeId, liveHit.productCode);
    }
    const refHit = params.referenceParts?.get(draft.partId);
    if (liveHit && !liveHit.inventoryScopeId && params.inventoryScopeId) {
      assertWritableInActiveScope(liveHit, scopeId, liveHit.productCode);
    }
    const part = liveHit ?? refHit;
    if (!part) throw new Error(`Stok kartı bulunamadı (${draft.partId}).`);
    if (part.archived) throw new Error(`${part.productCode} arşivlenmiş — stok işlemi engellendi.`);
    const inputQty = Number(draft.quantity);
    if (!Number.isFinite(inputQty) || (params.type !== 'Düzeltme' && inputQty <= 0) || (params.type === 'Düzeltme' && inputQty < 0)) {
      throw new Error(`${part.productCode} için geçersiz miktar: ${draft.quantity}`);
    }

    const lineIdem = `${params.idempotencyKey}:L${idx}:${part.id}`;
    if (params.existingLedger.some(l => l.idempotencyKey === lineIdem)) {
      throw new Error(`Yinelenen işlem engellendi (${part.productCode}).`);
    }

    const siId = `si_${part.id}_${params.defaultLocationId}`;
    const currSi = params.liveStockItems.get(siId);
    const isFreshSeed = !liveHit && Boolean(refHit);
    const currentStock = isFreshSeed ? 0 : (currSi ? Number(currSi.quantity) || 0 : Number(part.initialQty) || 0);
    const reserved = isFreshSeed ? 0 : (currSi ? Math.max(0, Number(currSi.reservedQty) || 0) : Math.max(0, Number(part.reservedQty) || 0));
    const available = currentStock - reserved;

    const delta = params.type === 'Giriş' ? inputQty : params.type === 'Çıkış' ? -inputQty : inputQty - currentStock;
    if (params.type === 'Çıkış' && !params.allowNegativeStock && inputQty > available) {
      throw new Error(`${part.productCode} yetersiz kullanılabilir stok! Mevcut: ${currentStock}, Rezerve: ${reserved}, Kullanılabilir: ${available}`);
    }
    const resultingStock = currentStock + delta;
    if (!params.allowNegativeStock && resultingStock < 0) {
      throw new Error(`${part.productCode} negatif stok oluşturur (${resultingStock}).`);
    }

    const qtyAbs = params.type === 'Düzeltme' ? Math.abs(delta) : inputQty;
    totalQty += qtyAbs;
    const unitCost = draft.unitCost ?? part.purchasePrice ?? currSi?.unitCost ?? 0;
    const direction: 'IN' | 'OUT' | 'ADJUST' = params.type === 'Giriş' ? 'IN' : params.type === 'Çıkış' ? 'OUT' : 'ADJUST';
    const ledId = `led_${params.receiptId}_${idx + 1}`;
    const mvId = `sh_${params.receiptId}_${idx + 1}`;
    const evId = `evt_${params.receiptId}_${idx + 1}`;

    const updatedPart: StokKarti = {
      ...part, initialQty: resultingStock, purchasePrice: unitCost,
      catalogOnly: false, enteredViaCamera: true,
      activatedAt: part.activatedAt || params.nowIso,
      inventoryScopeId: scopeId,
    };
    const updatedSi: StockItem = {
      id: siId, partId: part.id, productCode: part.productCode, productName: part.productName,
      warehouseId: currSi?.warehouseId || params.defaultWarehouseId, locationId: params.defaultLocationId,
      quantity: resultingStock, reservedQty: Math.min(reserved, Math.max(0, resultingStock)),
      status: resultingStock <= (part.safetyStock || 0) ? 'ATTENTION' : 'OK',
      barcode: currSi?.barcode || part.barcode || `${params.barcodePrefix}-SI-${part.productCode}`,
      unitCost, updatedAt: params.nowIso, inventoryScopeId: scopeId,
    };
    const ledger: InventoryLedgerEntry = {
      id: ledId, transactionId: `${params.receiptId}-L${idx + 1}`, idempotencyKey: lineIdem,
      operationType: opType, partId: part.id, productCode: part.productCode, productName: part.productName,
      quantityDelta: delta, previousQty: currentStock, resultingQty: resultingStock,
      sourceLocationId: direction === 'OUT' ? params.defaultLocationId : null,
      destinationLocationId: params.defaultLocationId, timestamp: params.nowIso, actor: params.actor,
      documentRef: params.receiptNumber, reason: params.description || params.type, unitCost, inventoryScopeId: scopeId,
    };
    const movement: StokHareketi = {
      id: mvId, date: dateOnly, fisNo: params.receiptNumber, type: params.type,
      productCode: part.productCode, productName: part.productName, quantity: qtyAbs,
      location: params.defaultLocationId, personel: params.actor, notes: params.description,
      receiptId: params.receiptId, transactionAt: params.nowIso, direction,
      previousQty: currentStock, resultingQty: resultingStock, unit: part.unit || 'Adet',
      lineIndex: idx + 1, status: 'COMPLETED', inventoryScopeId: scopeId,
    };
    const domainEvent: InventoryDomainEvent = {
      id: evId, type: opType === 'RECEIVE' ? 'StockReceived' : opType === 'ISSUE' ? 'StockIssued' : 'StockAdjusted',
      producer: 'aisrp-quick-stock', timestamp: params.nowIso, entityId: part.id, entityCode: part.productCode,
      summary: `${params.receiptNumber} · ${part.productCode} (${delta >= 0 ? '+' : ''}${delta})`,
      actor: params.actor, severity: resultingStock <= (part.safetyStock || 0) ? 'warning' : 'success',
      payload: { receiptId: params.receiptId, receiptNumber: params.receiptNumber, productCode: part.productCode, delta, resultingStock },
      inventoryScopeId: scopeId,
    };

    updatedParts.push(updatedPart);
    events.push(domainEvent);
    lines.push({
      id: `rl_${params.receiptId}_${idx + 1}`, receiptId: params.receiptId, partId: part.id,
      productCode: part.productCode, productName: part.productName, barcode: part.barcode,
      quantity: qtyAbs, countedQty: params.type === 'Düzeltme' ? inputQty : undefined,
      unit: part.unit || 'Adet', movementDirection: direction, previousBalance: currentStock,
      resultingBalance: resultingStock, quantityDelta: delta, unitCost,
      movementId: mvId, ledgerEntryId: ledId, createdAt: params.nowIso,
    });
    ops.push(
      { colName: 'stoklar', id: updatedPart.id, data: updatedPart as unknown as Record<string, unknown> },
      { colName: 'stockItems', id: updatedSi.id, data: updatedSi as unknown as Record<string, unknown> },
      { colName: 'inventoryLedger', id: ledger.id, data: ledger as unknown as Record<string, unknown> },
      { colName: 'stokHareketleri', id: movement.id, data: movement as unknown as Record<string, unknown> },
      { colName: 'inventoryEvents', id: domainEvent.id, data: domainEvent as unknown as Record<string, unknown> },
      createOutboxWriteOp({
        eventType: mapInventoryOperationToOutboxType(opType), aggregateType: 'StockMovement', aggregateId: ledId,
        idempotencyKey: lineIdem, correlationId: params.receiptId, actor: params.actor, occurredAt: params.nowIso,
        payload: { receiptId: params.receiptId, receiptNumber: params.receiptNumber, partId: part.id, productCode: part.productCode, operationType: opType, quantityDelta: delta, previousQty: currentStock, resultingQty: resultingStock, inventoryScopeId: scopeId },
      })
    );
  });

  const receipt: StockReceipt = {
    id: params.receiptId, receiptNumber: params.receiptNumber, movementType: params.type,
    transactionDate: params.nowIso, displayDateTime, description: params.description.trim() || `AISRP ${params.type}`,
    status: 'COMPLETED', warehouseId: params.defaultWarehouseId, warehouseDisabled: false,
    responsiblePersonnelId: null, personnelDisabled: true, itemCount: lines.length,
    totalQuantity: totalQty, idempotencyKey: params.idempotencyKey, lines, createdAt: params.nowIso, createdBy: params.actor,
    inventoryScopeId: scopeId,
  };
  ops.unshift({ colName: 'stockReceipts', id: receipt.id, data: receipt as unknown as Record<string, unknown> });
  return { receipt, ops, updatedParts, events };
}
