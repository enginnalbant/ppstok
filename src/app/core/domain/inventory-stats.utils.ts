/** Canonical shared inventory statistics (single source of truth for Dashboard & Inventory views). */
import type { StockItem, StokKarti } from '../../models';

export interface CanonicalInventoryStats {
  readonly totalProducts: number;
  readonly activeProducts: number;
  readonly inactiveProducts: number;
  readonly outOfStockCount: number;
  readonly criticalStockCount: number;
  readonly lowStockCount: number;
  readonly negativeStockCount: number;
  readonly totalPhysicalStock: number;
  readonly totalReservedStock: number;
  readonly totalAvailableStock: number;
}

export function computeCanonicalInventoryStats(
  parts: readonly StokKarti[],
  stockItems: readonly StockItem[],
  lowStockWarningRatio = 1.25
): CanonicalInventoryStats {
  const byPart = new Map<string, StockItem[]>();
  const byCode = new Map<string, StockItem[]>();
  for (const si of stockItems) {
    byPart.set(si.partId, [...(byPart.get(si.partId) ?? []), si]);
    byCode.set(si.productCode, [...(byCode.get(si.productCode) ?? []), si]);
  }

  let activeProducts = 0, inactiveProducts = 0;
  let outOfStockCount = 0, criticalStockCount = 0, lowStockCount = 0, negativeStockCount = 0;
  let totalPhysicalStock = 0, totalReservedStock = 0;

  for (const part of parts) {
    if (part.archived) {
      inactiveProducts++;
      continue;
    }
    activeProducts++;
    const items = byPart.get(part.id) ?? byCode.get(part.productCode) ?? [];
    const physical = items.length > 0 ? items.reduce((s, i) => s + (i.quantity || 0), 0) : (part.initialQty || 0);
    const reserved = items.length > 0 ? items.reduce((s, i) => s + (i.reservedQty || 0), 0) : (part.reservedQty || 0);
    const safety = part.safetyStock || 0;

    totalPhysicalStock += physical;
    totalReservedStock += reserved;

    if (physical < 0) negativeStockCount++;
    if (physical <= 0) outOfStockCount++;
    else if (physical <= safety) criticalStockCount++;
    else if (safety > 0 && physical <= safety * lowStockWarningRatio) lowStockCount++;
  }

  return {
    totalProducts: parts.length,
    activeProducts,
    inactiveProducts,
    outOfStockCount,
    criticalStockCount,
    lowStockCount,
    negativeStockCount,
    totalPhysicalStock,
    totalReservedStock,
    // Canonical invariant: Available Stock = Physical Stock - Reserved Stock
    totalAvailableStock: totalPhysicalStock - totalReservedStock,
  };
}
