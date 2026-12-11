import type {
  InventoryDomainEvent,
  InventoryLedgerEntry,
  InventoryOperationType,
  InventorySettings,
  StockItem,
  StokHareketi,
  StokKarti
} from '../../../models';
import { buildStockItemSnapshot, buildTransactionArtifacts } from './stock-tx-records.utils';

export interface StockTransactionRequest {
  operationType: InventoryOperationType;
  part: StokKarti;
  quantity: number;
  sourceLocationId?: string | null;
  destinationLocationId?: string | null;
  warehouseId: string;
  destinationWarehouseId?: string;
  actor: string;
  documentRef?: string;
  reason?: string;
  unitCost?: number;
  idempotencyKey?: string;
  nowIso?: string;
}

export interface StockTransactionPlan {
  ok: boolean;
  error?: string;
  updatedPart?: StokKarti;
  upsertedStockItems: StockItem[];
  ledgerEntries: InventoryLedgerEntry[];
  legacyMovement?: StokHareketi;
  events: InventoryDomainEvent[];
}

function failPlan(error: string): StockTransactionPlan {
  return { ok: false, error, upsertedStockItems: [], ledgerEntries: [], events: [] };
}

export function planStockTransaction(
  req: StockTransactionRequest,
  existingItems: StockItem[],
  existingLedger: InventoryLedgerEntry[],
  settings: Pick<InventorySettings, 'allowNegativeStock' | 'barcodePrefix'>
): StockTransactionPlan {
  const now = req.nowIso || new Date().toISOString();
  const txId = `TX-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
  const idemKey = req.idempotencyKey || `${req.operationType}:${req.part.id}:${req.quantity}:${now}`;

  if (existingLedger.some(l => l.idempotencyKey === idemKey)) {
    return failPlan('Yinelenen işlem engellendi (idempotency anahtarı zaten işlendi).');
  }
  const allowZero = req.operationType === 'ADJUST' || req.operationType === 'RECONCILE';
  if (!Number.isFinite(req.quantity) || (!allowZero && req.quantity <= 0)) {
    return failPlan('Geçersiz miktar: pozitif bir sayı girilmelidir.');
  }

  const prevTotal = req.part.initialQty || 0;
  const cost = req.unitCost ?? req.part.purchasePrice ?? 0;
  const targetLocId = req.destinationLocationId || req.sourceLocationId || req.part.defaultLocationId || 'loc_default';
  const findItem = (locId: string) =>
    existingItems.find(i => (i.partId === req.part.id || i.productCode === req.part.productCode) && i.locationId === locId);

  const upserted: StockItem[] = [];
  let delta = 0;
  let resultingTotal = prevTotal;
  let legacyType: StokHareketi['type'] = 'Giriş';

  if (req.operationType === 'RECEIVE') {
    delta = req.quantity;
    resultingTotal = prevTotal + delta;
    const curr = findItem(targetLocId);
    upserted.push(buildStockItemSnapshot(curr, req.part, req.destinationWarehouseId || req.warehouseId, targetLocId, (curr?.quantity ?? prevTotal) + delta, curr?.reservedQty || 0, cost, settings.barcodePrefix, now));
  } else if (req.operationType === 'ISSUE') {
    delta = -req.quantity;
    resultingTotal = prevTotal + delta;
    legacyType = 'Çıkış';
    if (!settings.allowNegativeStock && resultingTotal < 0) {
      return failPlan(`Negatif stok engeli: Mevcut stok (${prevTotal}) çıkış miktarından (${req.quantity}) az.`);
    }
    const curr = findItem(targetLocId);
    const nextLocQty = (curr?.quantity ?? prevTotal) - req.quantity;
    if (!settings.allowNegativeStock && curr && nextLocQty < 0) {
      return failPlan(`Lokasyon stoğu yetersiz (${curr.quantity} < ${req.quantity}).`);
    }
    upserted.push(buildStockItemSnapshot(curr, req.part, curr?.warehouseId || req.warehouseId, targetLocId, nextLocQty, Math.min(curr?.reservedQty || 0, Math.max(0, nextLocQty)), cost, settings.barcodePrefix, now));
  } else if (req.operationType === 'TRANSFER') {
    const srcId = req.sourceLocationId;
    const dstId = req.destinationLocationId;
    if (!srcId || !dstId || srcId === dstId) return failPlan('Transfer için farklı kaynak ve hedef lokasyon seçilmelidir.');
    const srcItem = findItem(srcId);
    const srcQty = srcItem?.quantity ?? prevTotal;
    if (!settings.allowNegativeStock && srcQty < req.quantity) return failPlan(`Kaynak lokasyonda yeterli stok yok (${srcQty} < ${req.quantity}).`);
    const dstItem = findItem(dstId);
    legacyType = 'Transfer';
    upserted.push(
      buildStockItemSnapshot(srcItem, req.part, srcItem?.warehouseId || req.warehouseId, srcId, srcQty - req.quantity, Math.min(srcItem?.reservedQty || 0, Math.max(0, srcQty - req.quantity)), cost, settings.barcodePrefix, now),
      buildStockItemSnapshot(dstItem, req.part, req.destinationWarehouseId || req.warehouseId, dstId, (dstItem?.quantity || 0) + req.quantity, dstItem?.reservedQty || 0, cost, settings.barcodePrefix, now)
    );
  } else if (req.operationType === 'ADJUST' || req.operationType === 'RECONCILE') {
    if (!settings.allowNegativeStock && req.quantity < 0) return failPlan('Negatif stok engeli: Sayım/düzeltme miktarı 0 altında olamaz.');
    delta = req.quantity - prevTotal;
    resultingTotal = req.quantity;
    legacyType = delta >= 0 ? 'Giriş' : 'Çıkış';
    const curr = findItem(targetLocId);
    upserted.push(buildStockItemSnapshot(curr, req.part, curr?.warehouseId || req.warehouseId, targetLocId, Math.max(0, (curr?.quantity ?? prevTotal) + delta), curr?.reservedQty || 0, cost, settings.barcodePrefix, now));
  } else {
    const curr = findItem(targetLocId);
    const currRes = curr?.reservedQty ?? req.part.reservedQty ?? 0;
    const nextRes = req.operationType === 'RESERVE' ? currRes + req.quantity : Math.max(0, currRes - req.quantity);
    if (req.operationType === 'RESERVE' && nextRes > prevTotal) return failPlan(`Mevcut stoktan (${prevTotal}) fazla rezervasyon yapılamaz.`);
    upserted.push(buildStockItemSnapshot(curr, req.part, curr?.warehouseId || req.warehouseId, targetLocId, curr?.quantity ?? prevTotal, nextRes, cost, settings.barcodePrefix, now));
  }

  const nextReservedTotal = req.operationType === 'RESERVE'
    ? (req.part.reservedQty || 0) + req.quantity
    : req.operationType === 'RELEASE_RESERVE'
      ? Math.max(0, (req.part.reservedQty || 0) - req.quantity)
      : req.part.reservedQty || 0;

  const { ledgerEntry, events, legacyMovement } = buildTransactionArtifacts({
    txId, idemKey, operationType: req.operationType, part: req.part, quantity: req.quantity,
    delta, prevTotal, resultingTotal, sourceLocationId: req.sourceLocationId, destinationLocationId: targetLocId,
    actor: req.actor, documentRef: req.documentRef, reason: req.reason, unitCost: cost, legacyType, now
  });

  return {
    ok: true,
    updatedPart: { ...req.part, initialQty: resultingTotal, reservedQty: nextReservedTotal },
    upsertedStockItems: upserted,
    ledgerEntries: [ledgerEntry],
    legacyMovement,
    events
  };
}
