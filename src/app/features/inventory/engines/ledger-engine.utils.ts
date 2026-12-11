import type { InventoryLedgerEntry, InventoryOperationType, StokHareketi } from '../../../models';

export interface DiscrepancyReport {
  productCode: string;
  productName: string;
  adjustmentCount: number;
  netAdjustmentDelta: number;
  lastTimestamp: string;
}

export function mergeUnifiedLedger(
  ledger: InventoryLedgerEntry[],
  legacyMovements: StokHareketi[]
): InventoryLedgerEntry[] {
  const seenRefs = new Set(ledger.map(l => `${l.documentRef || l.transactionId}:${l.productCode}`));
  const mappedLegacy: InventoryLedgerEntry[] = [];

  for (const mv of legacyMovements) {
    const key = `${mv.fisNo}:${mv.productCode}`;
    if (seenRefs.has(key)) continue;
    const opType: InventoryOperationType =
      mv.type === 'Giriş'
        ? 'RECEIVE'
        : mv.type === 'Düzeltme'
          ? 'ADJUST'
          : mv.type === 'Transfer'
            ? 'TRANSFER'
            : 'ISSUE';
    const delta = opType === 'RECEIVE' ? mv.quantity : opType === 'ISSUE' ? -mv.quantity : mv.quantity;
    mappedLegacy.push({
      id: `legacy_${mv.id}`,
      transactionId: mv.fisNo || mv.id,
      idempotencyKey: `legacy:${mv.id}`,
      operationType: opType,
      partId: mv.productCode,
      productCode: mv.productCode,
      productName: mv.productName,
      quantityDelta: delta,
      previousQty: 0,
      resultingQty: 0,
      sourceLocationId: opType === 'ISSUE' || opType === 'TRANSFER' ? mv.location : null,
      destinationLocationId: mv.location || 'Merkez Depo',
      timestamp: mv.date.includes('T') ? mv.date : `${mv.date}T09:00:00.000Z`,
      actor: mv.personel || 'Sistem',
      documentRef: mv.fisNo,
      reason: mv.notes || mv.type
    });
  }

  return [...ledger, ...mappedLegacy].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export function filterLedgerEntries(
  entries: InventoryLedgerEntry[],
  query: string,
  opType: string,
  dateFrom?: string,
  dateTo?: string
): InventoryLedgerEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter(e => {
    if (opType && opType !== 'ALL' && e.operationType !== opType) return false;
    const d = e.timestamp.slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    if (!q) return true;
    const text = `${e.productCode} ${e.productName} ${e.transactionId} ${e.documentRef || ''} ${e.actor} ${e.reason || ''}`.toLowerCase();
    return text.includes(q);
  });
}

export function detectRepeatedDiscrepancies(
  ledger: InventoryLedgerEntry[],
  thresholdCount = 2
): DiscrepancyReport[] {
  const grouped = new Map<string, DiscrepancyReport>();
  for (const entry of ledger) {
    if (entry.operationType !== 'ADJUST' && entry.operationType !== 'RECONCILE') continue;
    if (entry.quantityDelta === 0) continue;
    const curr = grouped.get(entry.productCode) || {
      productCode: entry.productCode,
      productName: entry.productName,
      adjustmentCount: 0,
      netAdjustmentDelta: 0,
      lastTimestamp: entry.timestamp
    };
    curr.adjustmentCount += 1;
    curr.netAdjustmentDelta += entry.quantityDelta;
    if (entry.timestamp > curr.lastTimestamp) curr.lastTimestamp = entry.timestamp;
    grouped.set(entry.productCode, curr);
  }
  return Array.from(grouped.values())
    .filter(r => r.adjustmentCount >= thresholdCount)
    .sort((a, b) => b.adjustmentCount - a.adjustmentCount);
}
