import type { InventoryLedgerEntry, StockItem } from '../../models';

export interface InventoryReconciliationMismatch {
  partId: string;
  productCode: string;
  warehouseId: string;
  locationId: string;
  ledgerOnHand: number;
  stockItemQty: number;
  delta: number;
  lastLedgerEntryId: string | null;
  lastLedgerTimestamp: string | null;
}

export interface InventoryReconciliationReport {
  checkedAt: string;
  totalLedgerEntries: number;
  totalStockItems: number;
  mismatchCount: number;
  isBalanced: boolean;
  mismatches: InventoryReconciliationMismatch[];
}

function balanceKey(partId: string, warehouseId?: string, locationId?: string): string {
  return `${partId}|${warehouseId || 'default'}|${locationId || 'default'}`;
}

/**
 * Pure read-only reconciliation between append-only `inventoryLedger` and
 * projected `stockItems` balances. Never mutates state automatically.
 */
export function reconcileInventoryLedgerWithBalances(
  ledger: readonly InventoryLedgerEntry[],
  stockItems: readonly StockItem[],
  tolerance = 0.0001
): InventoryReconciliationReport {
  const ledgerTotals = new Map<string, {
    partId: string;
    productCode: string;
    warehouseId: string;
    locationId: string;
    qty: number;
    lastId: string | null;
    lastTs: string | null;
  }>();

  for (const entry of ledger) {
    const wh = entry.targetWarehouseId || entry.sourceWarehouseId || 'default';
    const loc = entry.targetLocationId || entry.sourceLocationId || 'default';
    const key = balanceKey(entry.partId, wh, loc);
    const prev = ledgerTotals.get(key) ?? {
      partId: entry.partId,
      productCode: entry.productCode,
      warehouseId: wh,
      locationId: loc,
      qty: 0,
      lastId: null,
      lastTs: null
    };
    const delta = Number(entry.quantityDelta ?? 0);
    prev.qty = Math.round((prev.qty + delta) * 10000) / 10000;
    if (!prev.lastTs || (entry.timestamp && entry.timestamp >= prev.lastTs)) {
      prev.lastTs = entry.timestamp || prev.lastTs;
      prev.lastId = entry.id || prev.lastId;
    }
    ledgerTotals.set(key, prev);
  }

  const itemTotals = new Map<string, { partId: string; productCode: string; warehouseId: string; locationId: string; qty: number }>();
  for (const item of stockItems) {
    const wh = item.warehouseId || 'default';
    const loc = item.locationId || 'default';
    const key = balanceKey(item.partId, wh, loc);
    const prev = itemTotals.get(key) ?? {
      partId: item.partId,
      productCode: item.productCode,
      warehouseId: wh,
      locationId: loc,
      qty: 0
    };
    prev.qty = Math.round((prev.qty + Number(item.quantity ?? 0)) * 10000) / 10000;
    itemTotals.set(key, prev);
  }

  const allKeys = new Set<string>([...ledgerTotals.keys(), ...itemTotals.keys()]);
  const mismatches: InventoryReconciliationMismatch[] = [];
  for (const key of allKeys) {
    const l = ledgerTotals.get(key);
    const s = itemTotals.get(key);
    const ledgerQty = l?.qty ?? 0;
    const stockQty = s?.qty ?? 0;
    const delta = Math.round((stockQty - ledgerQty) * 10000) / 10000;
    if (Math.abs(delta) > tolerance) {
      mismatches.push({
        partId: l?.partId ?? s?.partId ?? '',
        productCode: l?.productCode ?? s?.productCode ?? '',
        warehouseId: l?.warehouseId ?? s?.warehouseId ?? 'default',
        locationId: l?.locationId ?? s?.locationId ?? 'default',
        ledgerOnHand: ledgerQty,
        stockItemQty: stockQty,
        delta,
        lastLedgerEntryId: l?.lastId ?? null,
        lastLedgerTimestamp: l?.lastTs ?? null
      });
    }
  }

  return {
    checkedAt: new Date().toISOString(),
    totalLedgerEntries: ledger.length,
    totalStockItems: stockItems.length,
    mismatchCount: mismatches.length,
    isBalanced: mismatches.length === 0,
    mismatches
  };
}
