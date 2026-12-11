import type {
  InventoryDomainEvent,
  InventoryLedgerEntry,
  InventoryOperationType,
  StockItem,
  StokHareketi,
  StokKarti
} from '../../../models';

const EVENT_TYPE_MAP: Record<InventoryOperationType, InventoryDomainEvent['type']> = {
  RECEIVE: 'StockReceived',
  ISSUE: 'StockIssued',
  ADJUST: 'StockAdjusted',
  TRANSFER: 'StockTransferred',
  RESERVE: 'StockReserved',
  RELEASE_RESERVE: 'StockReserved',
  RECONCILE: 'InventoryReconciled'
};

export function buildStockItemSnapshot(
  base: StockItem | undefined,
  part: StokKarti,
  warehouseId: string,
  locationId: string,
  quantity: number,
  reservedQty: number,
  unitCost: number,
  barcodePrefix: string,
  now: string
): StockItem {
  return {
    id: base?.id || `si_${part.id}_${locationId}`,
    partId: part.id,
    productCode: part.productCode,
    productName: part.productName,
    warehouseId,
    locationId,
    quantity,
    reservedQty,
    status: base?.status || 'OK',
    unitCost,
    barcode: base?.barcode || `${barcodePrefix}SI-${part.productCode}`,
    updatedAt: now
  };
}

export function buildTransactionArtifacts(params: {
  txId: string;
  idemKey: string;
  operationType: InventoryOperationType;
  part: StokKarti;
  quantity: number;
  delta: number;
  prevTotal: number;
  resultingTotal: number;
  sourceLocationId?: string | null;
  destinationLocationId: string;
  actor: string;
  documentRef?: string;
  reason?: string;
  unitCost: number;
  legacyType: StokHareketi['type'];
  now: string;
}): {
  ledgerEntry: InventoryLedgerEntry;
  events: InventoryDomainEvent[];
  legacyMovement?: StokHareketi;
} {
  const actor = params.actor || 'Envanter Yöneticisi';
  const ledgerEntry: InventoryLedgerEntry = {
    id: `led_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`,
    transactionId: params.txId,
    idempotencyKey: params.idemKey,
    operationType: params.operationType,
    partId: params.part.id,
    productCode: params.part.productCode,
    productName: params.part.productName,
    quantityDelta: params.operationType === 'TRANSFER' ? params.quantity : params.delta,
    previousQty: params.prevTotal,
    resultingQty: params.resultingTotal,
    sourceLocationId: params.sourceLocationId || null,
    destinationLocationId: params.destinationLocationId,
    timestamp: params.now,
    actor,
    documentRef: params.documentRef || params.txId,
    reason: params.reason || '',
    unitCost: params.unitCost
  };

  const events: InventoryDomainEvent[] = [
    {
      id: `evt_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`,
      type: EVENT_TYPE_MAP[params.operationType],
      producer: 'StockEngine',
      timestamp: params.now,
      entityId: params.part.id,
      entityCode: params.part.productCode,
      summary: `${params.part.productCode} (${params.part.productName}): ${params.operationType} ${params.quantity} ${params.part.unit} -> Bakiye: ${params.resultingTotal}`,
      actor,
      severity: params.operationType === 'ISSUE' && params.resultingTotal <= params.part.safetyStock ? 'warning' : 'success',
      payload: { previousQty: params.prevTotal, resultingQty: params.resultingTotal, delta: params.delta, txId: params.txId }
    }
  ];

  if (params.resultingTotal <= params.part.safetyStock && params.prevTotal > params.part.safetyStock) {
    events.push({
      id: `evt_thr_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`,
      type: 'StockThresholdReached',
      producer: 'StockEngine',
      timestamp: params.now,
      entityId: params.part.id,
      entityCode: params.part.productCode,
      summary: `Kritik eşik aşıldı: ${params.part.productCode} (${params.resultingTotal} <= ${params.part.safetyStock}).`,
      actor: 'Sistem Kural Motoru',
      severity: 'critical',
      payload: { resultingQty: params.resultingTotal, safetyStock: params.part.safetyStock }
    });
  }

  const legacyMovement: StokHareketi | undefined =
    params.operationType === 'RESERVE' || params.operationType === 'RELEASE_RESERVE'
      ? undefined
      : {
          id: `sh_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`,
          date: params.now.slice(0, 10),
          fisNo: params.documentRef || params.txId,
          type: params.legacyType,
          productCode: params.part.productCode,
          productName: params.part.productName,
          quantity: Math.abs(params.operationType === 'TRANSFER' ? params.quantity : params.delta || params.quantity),
          location: params.destinationLocationId,
          personel: actor,
          notes: params.reason || `${params.operationType} (${params.txId})`
        };

  return { ledgerEntry, events, legacyMovement };
}
