import type { AtomicWriteOperation } from '../../../core/database/firestore-helpers';
import { createOutboxWriteOp, mapInventoryOperationToOutboxType } from '../../../core/outbox/outbox-event.builder';
import type {
  InventoryDomainEvent, InventoryLedgerEntry, InventorySettings,
  StockItem, StockReceipt, StockReceiptLine, StokHareketi, StokHareketiType, StokKarti
} from '../../../models';
import { evaluateReceiptDraftLines, mapWizardChoiceToOperation, type WizardDraftLine, type WizardMovementChoice } from './stock-receipt-eval.utils';
import { buildStockItemSnapshot, buildTransactionArtifacts } from './stock-tx-records.utils';

export interface BuiltReceiptCommit {
  receipt: StockReceipt;
  updatedParts: StokKarti[];
  events: InventoryDomainEvent[];
  ops: AtomicWriteOperation[];
}

export function buildAtomicReceiptCommit(params: {
  receiptId: string;
  receiptNumber: string;
  choice: StokHareketiType;
  drafts: WizardDraftLine[];
  description: string;
  idempotencyKey: string;
  nowIso: string;
  dateOnly: string;
  displayDateTime: string;
  liveParts: Map<string, StokKarti>;
  liveStockItems: Map<string, StockItem>;
  existingLedger: InventoryLedgerEntry[];
  settings: Pick<InventorySettings, 'allowNegativeStock' | 'barcodePrefix' | 'defaultActor'>;
  defaultWarehouseId: string;
  defaultLocationId: string;
}): BuiltReceiptCommit {
  const opType = mapWizardChoiceToOperation(params.choice as WizardMovementChoice);
  if (!opType) throw new Error('Seçili hareket türü şu anda desteklenmiyor.');

  const evalRes = evaluateReceiptDraftLines(params.choice as WizardMovementChoice, params.drafts, params.liveParts, params.settings);
  if (!evalRes.canSubmit) throw new Error(evalRes.blockReason || 'Fiş doğrulamadan geçemedi.');

  const actor = params.settings.defaultActor || 'Sistem';
  const lines: StockReceiptLine[] = [];
  const updatedParts: StokKarti[] = [];
  const allEvents: InventoryDomainEvent[] = [];
  const ops: AtomicWriteOperation[] = [];

  evalRes.lines.forEach((line, index) => {
    const lineIdemKey = `${params.idempotencyKey}:line:${index}:${line.part.id}`;
    if (params.existingLedger.some(l => l.idempotencyKey === lineIdemKey)) {
      throw new Error(`Yinelenen işlem engellendi (${line.part.productCode}).`);
    }
    const siId = `si_${line.part.id}_${params.defaultLocationId}`;
    const currSi = params.liveStockItems.get(siId);
    const nextSiQty = Math.max(0, (currSi?.quantity ?? line.currentStock) + line.delta);
    const updatedSi = buildStockItemSnapshot(
      currSi, line.part, currSi?.warehouseId || params.defaultWarehouseId, params.defaultLocationId,
      nextSiQty, Math.min(currSi?.reservedQty || 0, nextSiQty), line.part.purchasePrice ?? 0, params.settings.barcodePrefix, params.nowIso
    );
    const txId = `${params.receiptId}-L${index + 1}`;
    const artifacts = buildTransactionArtifacts({
      txId, idemKey: lineIdemKey, operationType: opType, part: line.part, quantity: line.inputQty,
      delta: line.delta, prevTotal: line.currentStock, resultingTotal: line.expectedStock,
      sourceLocationId: line.direction === 'OUT' ? params.defaultLocationId : null,
      destinationLocationId: params.defaultLocationId, actor, documentRef: params.receiptNumber,
      reason: params.description || params.choice, unitCost: line.part.purchasePrice ?? 0,
      legacyType: params.choice, now: params.nowIso
    });
    const ledId = `led_${params.receiptId}_${index + 1}`;
    const mvId = `sh_${params.receiptId}_${index + 1}`;
    const ledgerEntry: InventoryLedgerEntry = { ...artifacts.ledgerEntry, id: ledId };
    const events = artifacts.events.map((ev, eIdx) => ({ ...ev, id: `evt_${params.receiptId}_${index + 1}_${eIdx + 1}` }));
    const qtyForMovement = params.choice === 'Düzeltme' ? Math.abs(line.delta) : line.inputQty;
    const movement: StokHareketi = {
      ...(artifacts.legacyMovement!),
      id: mvId,
      date: params.dateOnly,
      fisNo: params.receiptNumber,
      type: params.choice,
      quantity: qtyForMovement,
      location: 'Devre Dışı',
      personel: 'Devre Dışı',
      notes: params.description,
      receiptId: params.receiptId,
      transactionAt: params.nowIso,
      direction: line.direction,
      previousQty: line.currentStock,
      resultingQty: line.expectedStock,
      unit: line.part.unit || 'Adet',
      lineIndex: index + 1,
      status: 'COMPLETED'
    };

    const updatedPart: StokKarti = { ...line.part, initialQty: line.expectedStock };
    updatedParts.push(updatedPart);
    allEvents.push(...events);
    lines.push({
      id: `rl_${params.receiptId}_${index + 1}`, receiptId: params.receiptId, partId: line.part.id,
      productCode: line.part.productCode, productName: line.part.productName, barcode: line.part.barcode,
      quantity: qtyForMovement, countedQty: params.choice === 'Düzeltme' ? line.inputQty : undefined,
      unit: line.part.unit || 'Adet', movementDirection: line.direction,
      previousBalance: line.currentStock, resultingBalance: line.expectedStock, quantityDelta: line.delta,
      unitCost: line.part.purchasePrice, movementId: mvId, ledgerEntryId: ledId, createdAt: params.nowIso
    });
    ops.push(
      { colName: 'stoklar', id: updatedPart.id, data: updatedPart as unknown as Record<string, unknown> },
      { colName: 'stockItems', id: updatedSi.id, data: updatedSi as unknown as Record<string, unknown> },
      { colName: 'inventoryLedger', id: ledgerEntry.id, data: ledgerEntry as unknown as Record<string, unknown> },
      { colName: 'stokHareketleri', id: movement.id, data: movement as unknown as Record<string, unknown> },
      ...events.map(ev => ({ colName: 'inventoryEvents' as const, id: ev.id, data: ev as unknown as Record<string, unknown> })),
      createOutboxWriteOp({
        eventType: mapInventoryOperationToOutboxType(opType),
        aggregateType: 'StockMovement', aggregateId: ledgerEntry.id, idempotencyKey: lineIdemKey,
        correlationId: params.receiptId, actor, occurredAt: params.nowIso,
        payload: {
          receiptId: params.receiptId, receiptNumber: params.receiptNumber, partId: line.part.id,
          productCode: line.part.productCode, operationType: opType, quantityDelta: line.delta,
          previousQty: line.currentStock, resultingQty: line.expectedStock
        }
      })
    );
  });

  const receipt: StockReceipt = {
    id: params.receiptId, receiptNumber: params.receiptNumber, movementType: params.choice,
    transactionDate: params.nowIso, displayDateTime: params.displayDateTime, description: params.description.trim(),
    status: 'COMPLETED', warehouseId: null, warehouseDisabled: true, responsiblePersonnelId: null, personnelDisabled: true,
    itemCount: lines.length, totalQuantity: evalRes.totalMovementQty, idempotencyKey: params.idempotencyKey,
    lines, createdAt: params.nowIso, createdBy: actor
  };
  ops.unshift({ colName: 'stockReceipts', id: receipt.id, data: receipt as unknown as Record<string, unknown> });
  return { receipt, updatedParts, events: allEvents, ops };
}
