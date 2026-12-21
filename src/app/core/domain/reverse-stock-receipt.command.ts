import type {
  IntegrationOutboxEvent,
  InventoryLedgerEntry,
  StockItem,
  StockReceipt,
  StockReceiptLine,
  StokKarti
} from '../../models';
import { buildOutboxEvent, validateOutboxEvent } from '../outbox/outbox-event.builder';
import { createDomainError } from './domain-errors.utils';
import {
  SAFE_TX_WRITE_BUDGET,
  buildStockItemDocId,
  computeCommandFingerprint,
  findReceiptByIdempotencyKey,
  readRecordVersion,
  type DomainWriteOp,
  type ReverseStockReceiptCommand,
  type ReverseStockReceiptResult,
  type StockCommandState
} from './stock-receipt-command.types';

function requireNonEmpty(value: string | undefined, label: string): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) {
    throw createDomainError('VALIDATION_ERROR', `${label} alanı boş olamaz.`, { field: label });
  }
  return trimmed;
}

export function planReverseStockReceiptCommand(
  cmd: ReverseStockReceiptCommand,
  state: StockCommandState
): ReverseStockReceiptResult {
  const actor = (cmd.actor ?? '').trim();
  if (!actor) throw createDomainError('UNAUTHORIZED', 'Ters fiş işlemi için doğrulanmış aktör zorunludur.');
  const originalReceiptId = requireNonEmpty(cmd.originalReceiptId, 'originalReceiptId');
  const reversalReceiptId = requireNonEmpty(cmd.reversalReceiptId, 'reversalReceiptId');
  const reversalReceiptNumber = requireNonEmpty(cmd.reversalReceiptNumber, 'reversalReceiptNumber');
  const idempotencyKey = requireNonEmpty(cmd.idempotencyKey, 'idempotencyKey');
  const reason = requireNonEmpty(cmd.reason, 'reason');
  const inventoryScopeId = requireNonEmpty(cmd.inventoryScopeId, 'inventoryScopeId');
  const nowIso = requireNonEmpty(cmd.nowIso, 'nowIso');

  const payloadFingerprint = computeCommandFingerprint({
    op: 'REVERSE_STOCK_RECEIPT', originalReceiptId, inventoryScopeId, reason
  });

  const existingReversal = findReceiptByIdempotencyKey(state.receipts, idempotencyKey);
  if (existingReversal) {
    if (existingReversal['payloadFingerprint'] === payloadFingerprint) {
      const original = state.receipts.get(originalReceiptId) ?? existingReversal;
      return {
        status: 'IDEMPOTENT_REPLAY', originalReceipt: original, reversalReceipt: existingReversal, payloadFingerprint,
        updatedParts: [], updatedStockItems: [], ledgerEntries: [], outboxEvents: [], writeOps: [], estimatedWriteOps: 0
      };
    }
    throw createDomainError('IDEMPOTENCY_CONFLICT', undefined, { idempotencyKey, existingReceiptId: existingReversal.id });
  }

  const original = state.receipts.get(originalReceiptId);
  if (!original) throw createDomainError('NOT_FOUND', `Terslenecek fiş bulunamadı: ${originalReceiptId}`, { originalReceiptId });
  if (original.inventoryScopeId !== inventoryScopeId) {
    throw createDomainError('SCOPE_VIOLATION', `Fiş aktif envanter kapsamında değil: ${originalReceiptId}`, { originalReceiptId });
  }
  if (original.status === 'REVERSED' || original['reversedByReceiptId']) {
    throw createDomainError('ALREADY_REVERSED', undefined, { originalReceiptId, reversedByReceiptId: original['reversedByReceiptId'] ?? null });
  }
  if (original.movementType === 'Ters Fiş' || original['reversesReceiptId']) {
    throw createDomainError('VALIDATION_ERROR', 'Ters fiş yeniden terslenemez.', { originalReceiptId });
  }
  if (state.receipts.has(reversalReceiptId)) {
    throw createDomainError('IDEMPOTENCY_CONFLICT', `Ters fiş kimliği zaten kullanılmış: ${reversalReceiptId}`, { reversalReceiptId });
  }
  const sourceLines = original.lines ?? [];
  if (sourceLines.length === 0) {
    throw createDomainError('VALIDATION_ERROR', 'Satırı olmayan fiş terslenemez.', { originalReceiptId });
  }

  const allowNegative = Boolean(cmd.allowNegativeStock);
  const partsWork = new Map<string, StokKarti>();
  const stockItemsWork = new Map<string, StockItem>();
  const reversalLines: StockReceiptLine[] = [];
  const ledgerEntries: InventoryLedgerEntry[] = [];
  const outboxEvents: IntegrationOutboxEvent[] = [];
  const barcodePrefix = (cmd.barcodePrefix ?? 'PP-').trim() || 'PP-';
  let totalQuantity = 0;

  sourceLines.forEach((line, index) => {
    const qty = Number(line.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw createDomainError('VALIDATION_ERROR', `Kaynak fiş satır ${index + 1} miktarı geçersiz.`, { lineIndex: index });
    }
    const warehouseId = requireNonEmpty(line.warehouseId, `original.lines[${index}].warehouseId`);
    const locationId = requireNonEmpty(line.locationId, `original.lines[${index}].locationId`);
    const unit = requireNonEmpty(line.unit, `original.lines[${index}].unit`);

    const basePart = partsWork.get(line.partId) ?? state.parts.get(line.partId);
    if (!basePart) throw createDomainError('NOT_FOUND', `Ürün kartı bulunamadı: ${line.productCode}`, { partId: line.partId });
    if (basePart.inventoryScopeId !== inventoryScopeId) {
      throw createDomainError('SCOPE_VIOLATION', `Ürün kartı aktif envanter kapsamında değil: ${basePart.productCode}`, { partId: line.partId });
    }
    const expectedVersion = cmd.expectedPartVersions?.[line.partId];
    if (expectedVersion !== undefined && !partsWork.has(line.partId) && readRecordVersion(basePart) !== expectedVersion) {
      throw createDomainError('VERSION_CONFLICT', undefined, { partId: line.partId, expectedVersion, actualVersion: readRecordVersion(basePart) });
    }

    const prevTotal = Number(basePart.initialQty ?? 0);
    const nextTotal = prevTotal - qty;
    if (!allowNegative && nextTotal < 0) {
      throw createDomainError('INSUFFICIENT_STOCK', `Ters fiş için toplam stok yetersiz (${basePart.productCode}: mevcut ${prevTotal}, gereken ${qty}).`, {
        partId: basePart.id, available: prevTotal, requested: qty
      });
    }
    const siId = buildStockItemDocId(line.partId, locationId);
    const baseSi = stockItemsWork.get(siId) ?? state.stockItems.get(siId);
    const prevLocQty = Number(baseSi?.quantity ?? 0);
    const reservedQty = Number(baseSi?.reservedQty ?? 0);
    const nextLocQty = prevLocQty - qty;
    if (!allowNegative && (nextLocQty < 0 || nextLocQty < reservedQty)) {
      const freeQty = Math.max(0, prevLocQty - reservedQty);
      throw createDomainError('INSUFFICIENT_STOCK', `Lokasyon kullanılabilir stoğu yetersiz (${basePart.productCode}@${locationId}: serbest ${freeQty}, gereken ${qty}).`, {
        partId: basePart.id, locationId, locationQty: prevLocQty, reservedQty, requested: qty
      });
    }

    const nextVersion = partsWork.has(line.partId) ? readRecordVersion(basePart) : readRecordVersion(basePart) + 1;
    partsWork.set(line.partId, { ...basePart, initialQty: nextTotal, version: nextVersion });
    stockItemsWork.set(siId, {
      id: siId, inventoryScopeId, partId: basePart.id, productCode: basePart.productCode, productName: basePart.productName,
      warehouseId, locationId, quantity: nextLocQty, reservedQty,
      status: baseSi?.status || 'OK', unitCost: baseSi?.unitCost ?? line.unitCost ?? basePart.purchasePrice ?? 0,
      barcode: baseSi?.barcode || `${barcodePrefix}SI-${basePart.productCode}`, updatedAt: nowIso
    });

    const lineSeq = index + 1;
    const ledId = `led_${reversalReceiptId}_${lineSeq}`;
    const lineIdemKey = `${idempotencyKey}:line:${lineSeq}:${basePart.id}`;
    ledgerEntries.push({
      id: ledId, inventoryScopeId, transactionId: `${reversalReceiptId}-L${lineSeq}`, idempotencyKey: lineIdemKey,
      operationType: 'ISSUE', partId: basePart.id, productCode: basePart.productCode, productName: basePart.productName,
      warehouseId, locationId, unit, quantityDelta: -qty, previousQty: prevTotal, resultingQty: nextTotal,
      timestamp: nowIso, actor, reference: reversalReceiptNumber,
      reversesReceiptId: original.id, reversesLedgerEntryId: line['ledgerEntryId'] ?? null, notes: `Ters Fiş: ${reason}`
    });

    const outboxEvent = buildOutboxEvent({
      eventType: 'StockIssued', aggregateType: 'StockMovement', aggregateId: ledId,
      idempotencyKey: lineIdemKey, correlationId: reversalReceiptId, actor, sourceVersion: nextVersion, occurredAt: nowIso,
      payload: {
        receiptId: reversalReceiptId, receiptNumber: reversalReceiptNumber, reversalOfReceiptId: original.id,
        reversalReason: reason, inventoryScopeId, partId: basePart.id, productCode: basePart.productCode,
        warehouseId, locationId, unit, quantityDelta: -qty, previousQty: prevTotal, resultingQty: nextTotal
      }
    });
    const outboxCheck = validateOutboxEvent(outboxEvent);
    if (!outboxCheck.valid) {
      throw createDomainError('VALIDATION_ERROR', `Outbox olayı geçersiz: ${outboxCheck.errors.join(', ')}`);
    }
    outboxEvents.push(outboxEvent);
    reversalLines.push({
      id: `rl_${reversalReceiptId}_${lineSeq}`, partId: basePart.id, productCode: basePart.productCode, productName: basePart.productName,
      quantity: qty, unit, warehouseId, locationId, unitCost: line.unitCost,
      previousBalance: prevTotal, resultingBalance: nextTotal, quantityDelta: -qty, ledgerEntryId: ledId, notes: `Ters Fiş: ${reason}`
    });
    totalQuantity += qty;
  });

  const updatedOriginal: StockReceipt = {
    ...original, status: 'REVERSED', reversedAt: nowIso, reversedBy: actor,
    reversedByReceiptId: reversalReceiptId, reversalReason: reason
  };
  const reversalReceipt: StockReceipt = {
    id: reversalReceiptId, inventoryScopeId, receiptNumber: reversalReceiptNumber, movementType: 'Ters Fiş',
    transactionDate: nowIso, description: `Ters Fiş (${original.receiptNumber}): ${reason}`, status: 'COMPLETED',
    itemCount: reversalLines.length, totalQuantity, lines: reversalLines, idempotencyKey, payloadFingerprint,
    reversesReceiptId: original.id, createdAt: nowIso, createdBy: actor
  };
  const updatedParts = Array.from(partsWork.values());
  const updatedStockItems = Array.from(stockItemsWork.values());
  const writeOps: DomainWriteOp[] = [
    { colName: 'stockReceipts', id: updatedOriginal.id, data: updatedOriginal as unknown as Record<string, unknown> },
    { colName: 'stockReceipts', id: reversalReceipt.id, data: reversalReceipt as unknown as Record<string, unknown> },
    ...updatedParts.map(p => ({ colName: 'stoklar' as const, id: p.id, data: p as unknown as Record<string, unknown> })),
    ...updatedStockItems.map(s => ({ colName: 'stockItems' as const, id: s.id, data: s as unknown as Record<string, unknown> })),
    ...ledgerEntries.map(l => ({ colName: 'inventoryLedger' as const, id: l.id, data: l as unknown as Record<string, unknown> })),
    ...outboxEvents.map(e => ({ colName: 'integrationOutbox' as const, id: e.id, data: e as unknown as Record<string, unknown> }))
  ];
  const estimatedWriteOps = writeOps.length + (cmd.extraReservedWriteOps ?? 1);
  const maxWriteOps = cmd.maxWriteOps ?? SAFE_TX_WRITE_BUDGET;
  if (estimatedWriteOps > maxWriteOps) {
    throw createDomainError('TRANSACTION_LIMIT_EXCEEDED', `Ters fiş ${estimatedWriteOps} yazma üretiyor; limit ${maxWriteOps}.`, {
      estimatedWriteOps, maxWriteOps, lineCount: reversalLines.length
    });
  }
  return { status: 'APPLIED', originalReceipt: updatedOriginal, reversalReceipt, payloadFingerprint, updatedParts, updatedStockItems, ledgerEntries, outboxEvents, writeOps, estimatedWriteOps };
}
