import type {
  IntegrationOutboxEvent,
  InventoryLedgerEntry,
  StockItem,
  StockReceipt,
  StockReceiptLine,
  StokKarti
} from '../../models';
import { buildOutboxEvent, mapInventoryOperationToOutboxType, validateOutboxEvent } from '../outbox/outbox-event.builder';
import { createDomainError } from './domain-errors.utils';
import {
  applyLifecycleLineMutation,
  movementTypeForLifecycle,
  reqLifecycleText,
  validateLifecycleLines
} from './stock-lifecycle-line.utils';
import {
  SAFE_TX_WRITE_BUDGET,
  computeCommandFingerprint,
  findReceiptByIdempotencyKey,
  readRecordVersion,
  type DomainWriteOp,
  type StockCommandState
} from './stock-receipt-command.types';
import type {
  StockLifecycleCommand,
  StockLifecycleCommandResult
} from './stock-lifecycle-command.types';

export function planStockLifecycleCommand(
  cmd: StockLifecycleCommand,
  state: StockCommandState
): StockLifecycleCommandResult {
  const actor = (cmd.actor ?? '').trim();
  if (!actor) throw createDomainError('UNAUTHORIZED', 'Stok işlemi için doğrulanmış aktör zorunludur.');
  const receiptId = reqLifecycleText(cmd.receiptId, 'receiptId');
  const receiptNumber = reqLifecycleText(cmd.receiptNumber, 'receiptNumber');
  const idempotencyKey = reqLifecycleText(cmd.idempotencyKey, 'idempotencyKey');
  const scopeId = reqLifecycleText(cmd.inventoryScopeId, 'inventoryScopeId');
  const nowIso = reqLifecycleText(cmd.nowIso, 'nowIso');
  const lines = validateLifecycleLines(cmd);

  const payloadFingerprint = computeCommandFingerprint({
    op: `LIFECYCLE_${cmd.kind}`, scopeId, sourceRefId: (cmd.sourceRefId ?? '').trim(),
    description: (cmd.description ?? '').trim(), lines
  });
  const existing = findReceiptByIdempotencyKey(state.receipts, idempotencyKey);
  if (existing) {
    if (existing['payloadFingerprint'] === payloadFingerprint) {
      return { status: 'IDEMPOTENT_REPLAY', kind: cmd.kind, receipt: existing, payloadFingerprint, updatedParts: [], updatedStockItems: [], ledgerEntries: [], outboxEvents: [], writeOps: [], estimatedWriteOps: 0 };
    }
    throw createDomainError('IDEMPOTENCY_CONFLICT', undefined, { idempotencyKey, existingReceiptId: existing.id });
  }
  if (state.receipts.has(receiptId)) throw createDomainError('IDEMPOTENCY_CONFLICT', `Fiş kimliği zaten kullanılmış: ${receiptId}`);

  const partsWork = new Map<string, StokKarti>();
  const siWork = new Map<string, StockItem>();
  const receiptLines: StockReceiptLine[] = [];
  const ledgerEntries: InventoryLedgerEntry[] = [];
  const outboxEvents: IntegrationOutboxEvent[] = [];
  const prefix = (cmd.barcodePrefix ?? 'PP-').trim() || 'PP-';
  let totalQuantity = 0;

  lines.forEach((line, idx) => {
    const part = partsWork.get(line.partId) ?? state.parts.get(line.partId);
    if (!part) throw createDomainError('NOT_FOUND', `Ürün kartı bulunamadı: ${line.productCode}`, { partId: line.partId });
    if (part['archived']) throw createDomainError('VALIDATION_ERROR', `Arşivli ürün işleme kapalıdır: ${part.productCode}`);
    if (part.inventoryScopeId !== scopeId) throw createDomainError('SCOPE_VIOLATION', `Ürün aktif envanter kapsamında değil: ${part.productCode}`);
    const expVer = cmd.expectedPartVersions?.[line.partId];
    if (expVer !== undefined && !partsWork.has(line.partId) && readRecordVersion(part) !== expVer) {
      throw createDomainError('VERSION_CONFLICT', undefined, { partId: line.partId, expectedVersion: expVer, actualVersion: readRecordVersion(part) });
    }

    const prevTotal = Number(part.initialQty ?? 0);
    const mut = applyLifecycleLineMutation(cmd.kind, line, part, state, siWork, scopeId, prefix, nowIso);
    if (mut.skipped) return;

    const nextVer = partsWork.has(part.id) ? readRecordVersion(part) : readRecordVersion(part) + 1;
    partsWork.set(part.id, { ...part, initialQty: mut.nextTotal, version: nextVer });

    const seq = idx + 1;
    const ledId = `led_${receiptId}_${seq}`;
    const lineIdem = `${idempotencyKey}:line:${seq}:${part.id}`;
    ledgerEntries.push({
      id: ledId, inventoryScopeId: scopeId, transactionId: `${receiptId}-L${seq}`, idempotencyKey: lineIdem,
      operationType: mut.opType, partId: part.id, productCode: part.productCode, productName: part.productName,
      warehouseId: line.warehouseId, locationId: line.locationId, targetWarehouseId: line.targetWarehouseId ?? null,
      targetLocationId: line.targetLocationId ?? null, unit: line.unit, quantityDelta: mut.quantityDelta,
      previousQty: prevTotal, resultingQty: mut.nextTotal, movementQty: mut.lineAbsQty,
      timestamp: nowIso, actor, reference: receiptNumber, notes: line.notes || cmd.description || ''
    });

    const outbox = buildOutboxEvent({
      eventType: mapInventoryOperationToOutboxType(mut.opType), aggregateType: 'StockMovement', aggregateId: ledId,
      idempotencyKey: lineIdem, correlationId: receiptId, actor, sourceVersion: nextVer, occurredAt: nowIso,
      payload: {
        receiptId, receiptNumber, lifecycleKind: cmd.kind, sourceRefId: cmd.sourceRefId ?? null, inventoryScopeId: scopeId,
        partId: part.id, productCode: part.productCode, warehouseId: line.warehouseId, locationId: line.locationId,
        targetWarehouseId: line.targetWarehouseId ?? null, targetLocationId: line.targetLocationId ?? null,
        unit: line.unit, quantityDelta: mut.quantityDelta, movementQty: mut.lineAbsQty, previousQty: prevTotal, resultingQty: mut.nextTotal
      }
    });
    const check = validateOutboxEvent(outbox);
    if (!check.valid) throw createDomainError('VALIDATION_ERROR', `Outbox olayı geçersiz: ${check.errors.join(', ')}`);
    outboxEvents.push(outbox);
    receiptLines.push({
      id: `rl_${receiptId}_${seq}`, partId: part.id, productCode: part.productCode, productName: part.productName,
      quantity: mut.lineAbsQty, unit: line.unit, warehouseId: line.warehouseId, locationId: line.locationId,
      notes: line.notes, previousBalance: prevTotal, resultingBalance: mut.nextTotal, quantityDelta: mut.quantityDelta, ledgerEntryId: ledId
    });
    totalQuantity += mut.lineAbsQty;
  });

  if (receiptLines.length === 0) throw createDomainError('VALIDATION_ERROR', 'İşlenecek net stok farkı bulunamadı.');

  const updatedParts = Array.from(partsWork.values());
  const updatedStockItems = Array.from(siWork.values());
  const receipt: StockReceipt = {
    id: receiptId, inventoryScopeId: scopeId, receiptNumber, movementType: movementTypeForLifecycle(cmd.kind),
    transactionDate: nowIso, description: (cmd.description ?? '').trim(), status: 'COMPLETED',
    itemCount: receiptLines.length, totalQuantity, lines: receiptLines, idempotencyKey, payloadFingerprint,
    lifecycleKind: cmd.kind, sourceRefId: cmd.sourceRefId ?? null, createdAt: nowIso, createdBy: actor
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
    throw createDomainError('TRANSACTION_LIMIT_EXCEEDED', `Fiş ${estimatedWriteOps} yazma üretiyor; güvenli işlem limiti ${maxWriteOps}.`);
  }
  return { status: 'APPLIED', kind: cmd.kind, receipt, payloadFingerprint, updatedParts, updatedStockItems, ledgerEntries, outboxEvents, writeOps, estimatedWriteOps };
}
