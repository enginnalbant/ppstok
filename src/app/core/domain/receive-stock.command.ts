import type {
  IntegrationOutboxEvent,
  InventoryLedgerEntry,
  StockItem,
  StockReceipt,
  StockReceiptLine,
  StokKarti
} from '../../models';
import { buildOutboxEvent, validateOutboxEvent } from '../outbox/outbox-event.builder';
import { normalizeCurrency } from './currency.utils';
import { createDomainError } from './domain-errors.utils';
import {
  SAFE_TX_WRITE_BUDGET,
  buildStockItemDocId,
  computeCommandFingerprint,
  findReceiptByIdempotencyKey,
  readRecordVersion,
  type DomainWriteOp,
  type NormalizedReceiveLine,
  type ReceiveStockCommand,
  type ReceiveStockCommandResult,
  type StockCommandState
} from './stock-receipt-command.types';

function requireNonEmpty(value: string | undefined, label: string): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) {
    throw createDomainError('VALIDATION_ERROR', `${label} alanı boş olamaz.`, { field: label });
  }
  return trimmed;
}

function normalizeReceiveLines(cmd: ReceiveStockCommand): NormalizedReceiveLine[] {
  if (!Array.isArray(cmd.lines) || cmd.lines.length === 0) {
    throw createDomainError('VALIDATION_ERROR', 'Mal kabul fişinde en az bir satır bulunmalıdır.');
  }
  return cmd.lines.map((line, index) => {
    const partId = requireNonEmpty(line.partId, `lines[${index}].partId`);
    const productCode = requireNonEmpty(line.productCode, `lines[${index}].productCode`);
    const unit = requireNonEmpty(line.unit, `lines[${index}].unit`);
    const warehouseId = requireNonEmpty(line.warehouseId, `lines[${index}].warehouseId`);
    const locationId = requireNonEmpty(line.locationId, `lines[${index}].locationId`);
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      throw createDomainError('VALIDATION_ERROR', `Satır ${index + 1} miktarı 0'dan büyük olmalıdır.`, { lineIndex: index });
    }
    const unitCost = line.unitCost ?? 0;
    if (!Number.isFinite(unitCost) || unitCost < 0) {
      throw createDomainError('VALIDATION_ERROR', `Satır ${index + 1} birim maliyeti negatif olamaz.`, { lineIndex: index });
    }
    const rawCurrency = line.currency === null || line.currency === undefined ? '' : String(line.currency).trim();
    const currency = rawCurrency === '' ? 'TRY' : normalizeCurrency(rawCurrency);
    if (!currency) {
      throw createDomainError('UNSUPPORTED_CURRENCY', `Desteklenmeyen para birimi: "${rawCurrency}".`, { lineIndex: index, rawCurrency });
    }
    return { partId, productCode, quantity: line.quantity, unit, warehouseId, locationId, unitCost, currency, notes: (line.notes ?? '').trim() };
  });
}

export function planReceiveStockCommand(
  cmd: ReceiveStockCommand,
  state: StockCommandState
): ReceiveStockCommandResult {
  const actor = (cmd.actor ?? '').trim();
  if (!actor) throw createDomainError('UNAUTHORIZED', 'Mal kabul işlemi için doğrulanmış aktör zorunludur.');
  const receiptId = requireNonEmpty(cmd.receiptId, 'receiptId');
  const receiptNumber = requireNonEmpty(cmd.receiptNumber, 'receiptNumber');
  const idempotencyKey = requireNonEmpty(cmd.idempotencyKey, 'idempotencyKey');
  const inventoryScopeId = requireNonEmpty(cmd.inventoryScopeId, 'inventoryScopeId');
  const nowIso = requireNonEmpty(cmd.nowIso, 'nowIso');
  const normalizedLines = normalizeReceiveLines(cmd);

  const payloadFingerprint = computeCommandFingerprint({
    op: 'RECEIVE_STOCK', inventoryScopeId, sourceKind: cmd.sourceKind,
    sourceRefId: (cmd.sourceRefId ?? '').trim(), description: (cmd.description ?? '').trim(),
    lines: normalizedLines
  });

  const existingByKey = findReceiptByIdempotencyKey(state.receipts, idempotencyKey);
  if (existingByKey) {
    if (existingByKey['payloadFingerprint'] === payloadFingerprint) {
      return {
        status: 'IDEMPOTENT_REPLAY', receipt: existingByKey, payloadFingerprint,
        updatedParts: [], updatedStockItems: [], ledgerEntries: [], outboxEvents: [], writeOps: [], estimatedWriteOps: 0
      };
    }
    throw createDomainError('IDEMPOTENCY_CONFLICT', undefined, { idempotencyKey, existingReceiptId: existingByKey.id });
  }
  if (state.receipts.has(receiptId)) {
    throw createDomainError('IDEMPOTENCY_CONFLICT', `Fiş kimliği zaten kullanılmış: ${receiptId}`, { receiptId });
  }

  const partsWork = new Map<string, StokKarti>();
  const stockItemsWork = new Map<string, StockItem>();
  const receiptLines: StockReceiptLine[] = [];
  const ledgerEntries: InventoryLedgerEntry[] = [];
  const outboxEvents: IntegrationOutboxEvent[] = [];
  const barcodePrefix = (cmd.barcodePrefix ?? 'PP-').trim() || 'PP-';
  let totalQuantity = 0;

  normalizedLines.forEach((line, index) => {
    const basePart = partsWork.get(line.partId) ?? state.parts.get(line.partId);
    if (!basePart) throw createDomainError('NOT_FOUND', `Ürün kartı bulunamadı: ${line.productCode}`, { partId: line.partId });
    if (basePart['archived']) throw createDomainError('VALIDATION_ERROR', `Arşivli ürün işleme kapalıdır: ${basePart.productCode}`, { partId: line.partId });
    if (basePart.inventoryScopeId !== inventoryScopeId) {
      throw createDomainError('SCOPE_VIOLATION', `Ürün kartı aktif envanter kapsamında değil: ${basePart.productCode}`, { partId: line.partId });
    }
    const expectedVersion = cmd.expectedPartVersions?.[line.partId];
    if (expectedVersion !== undefined && !partsWork.has(line.partId) && readRecordVersion(basePart) !== expectedVersion) {
      throw createDomainError('VERSION_CONFLICT', undefined, { partId: line.partId, expectedVersion, actualVersion: readRecordVersion(basePart) });
    }

    const prevTotal = Number(basePart.initialQty ?? 0);
    const nextTotal = prevTotal + line.quantity;
    const nextVersion = partsWork.has(line.partId) ? readRecordVersion(basePart) : readRecordVersion(basePart) + 1;
    partsWork.set(line.partId, { ...basePart, initialQty: nextTotal, version: nextVersion });

    const siId = buildStockItemDocId(line.partId, line.locationId);
    const baseSi = stockItemsWork.get(siId) ?? state.stockItems.get(siId);
    if (baseSi && baseSi.inventoryScopeId && baseSi.inventoryScopeId !== inventoryScopeId) {
      throw createDomainError('SCOPE_VIOLATION', `Lokasyon stok kaydı aktif kapsamda değil: ${siId}`, { stockItemId: siId });
    }
    const prevLocQty = Number(baseSi?.quantity ?? 0);
    const nextLocQty = prevLocQty + line.quantity;
    stockItemsWork.set(siId, {
      id: siId, inventoryScopeId, partId: basePart.id, productCode: basePart.productCode, productName: basePart.productName,
      warehouseId: line.warehouseId, locationId: line.locationId, quantity: nextLocQty, reservedQty: Number(baseSi?.reservedQty ?? 0),
      status: baseSi?.status || 'OK', unitCost: line.unitCost > 0 ? line.unitCost : (baseSi?.unitCost ?? basePart.purchasePrice ?? 0),
      barcode: baseSi?.barcode || `${barcodePrefix}SI-${basePart.productCode}`, updatedAt: nowIso
    });

    const lineSeq = index + 1;
    const ledId = `led_${receiptId}_${lineSeq}`;
    const lineIdemKey = `${idempotencyKey}:line:${lineSeq}:${basePart.id}`;
    ledgerEntries.push({
      id: ledId, inventoryScopeId, transactionId: `${receiptId}-L${lineSeq}`, idempotencyKey: lineIdemKey,
      operationType: 'RECEIVE', partId: basePart.id, productCode: basePart.productCode, productName: basePart.productName,
      warehouseId: line.warehouseId, locationId: line.locationId, unit: line.unit,
      quantityDelta: line.quantity, previousQty: prevTotal, resultingQty: nextTotal,
      timestamp: nowIso, actor, reference: receiptNumber, notes: line.notes || cmd.description || ''
    });

    const outboxEvent = buildOutboxEvent({
      eventType: 'StockReceived', aggregateType: 'StockMovement', aggregateId: ledId,
      idempotencyKey: lineIdemKey, correlationId: receiptId, actor, sourceVersion: nextVersion, occurredAt: nowIso,
      payload: {
        receiptId, receiptNumber, sourceKind: cmd.sourceKind, sourceRefId: cmd.sourceRefId ?? null,
        inventoryScopeId, partId: basePart.id, productCode: basePart.productCode,
        warehouseId: line.warehouseId, locationId: line.locationId, unit: line.unit,
        quantityDelta: line.quantity, previousQty: prevTotal, resultingQty: nextTotal,
        unitCost: line.unitCost, currency: line.currency
      }
    });
    const outboxCheck = validateOutboxEvent(outboxEvent);
    if (!outboxCheck.valid) {
      throw createDomainError('VALIDATION_ERROR', `Outbox olayı geçersiz: ${outboxCheck.errors.join(', ')}`);
    }
    outboxEvents.push(outboxEvent);
    receiptLines.push({
      id: `rl_${receiptId}_${lineSeq}`, partId: basePart.id, productCode: basePart.productCode, productName: basePart.productName,
      quantity: line.quantity, unit: line.unit, warehouseId: line.warehouseId, locationId: line.locationId,
      unitCost: line.unitCost, currency: line.currency, notes: line.notes,
      previousBalance: prevTotal, resultingBalance: nextTotal, quantityDelta: line.quantity, ledgerEntryId: ledId
    });
    totalQuantity += line.quantity;
  });

  const updatedParts = Array.from(partsWork.values());
  const updatedStockItems = Array.from(stockItemsWork.values());
  const receipt: StockReceipt = {
    id: receiptId, inventoryScopeId, receiptNumber, movementType: 'Giriş', transactionDate: nowIso,
    description: (cmd.description ?? '').trim(), status: 'COMPLETED', itemCount: receiptLines.length, totalQuantity,
    lines: receiptLines, idempotencyKey, payloadFingerprint, sourceKind: cmd.sourceKind,
    sourceRefId: cmd.sourceRefId ?? null, createdAt: nowIso, createdBy: actor
  };

  const writeOps: DomainWriteOp[] = [
    { colName: 'stockReceipts', id: receipt.id, data: receipt as unknown as Record<string, unknown> },
    ...updatedParts.map(p => ({ colName: 'stoklar' as const, id: p.id, data: p as unknown as Record<string, unknown> })),
    ...updatedStockItems.map(s => ({ colName: 'stockItems' as const, id: s.id, data: s as unknown as Record<string, unknown> })),
    ...ledgerEntries.map(l => ({ colName: 'inventoryLedger' as const, id: l.id, data: l as unknown as Record<string, unknown> })),
    ...outboxEvents.map(e => ({ colName: 'integrationOutbox' as const, id: e.id, data: e as unknown as Record<string, unknown> }))
  ];
  const estimatedWriteOps = writeOps.length + (cmd.extraReservedWriteOps ?? 1);
  const maxWriteOps = cmd.maxWriteOps ?? SAFE_TX_WRITE_BUDGET;
  if (estimatedWriteOps > maxWriteOps) {
    throw createDomainError(
      'TRANSACTION_LIMIT_EXCEEDED',
      `Fiş ${estimatedWriteOps} yazma üretiyor; güvenli işlem limiti ${maxWriteOps}. Fişi bölün.`,
      { estimatedWriteOps, maxWriteOps, lineCount: receiptLines.length }
    );
  }
  return { status: 'APPLIED', receipt, payloadFingerprint, updatedParts, updatedStockItems, ledgerEntries, outboxEvents, writeOps, estimatedWriteOps };
}
