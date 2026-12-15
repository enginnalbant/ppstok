import type { StockItem, StockLocation, StokKarti, Warehouse } from '../../../models';

export interface LocationTreeNode {
  location: StockLocation;
  depth: number;
  directQty: number;
  recursiveQty: number;
  skuCount: number;
  utilizationPct: number;
  children: LocationTreeNode[];
}

export interface WarehouseUtilizationSummary {
  warehouse: Warehouse;
  locationCount: number;
  totalQty: number;
  distinctSkuCount: number;
  totalValue: number;
  utilizationPct: number;
  capacityAvailable?: boolean;
  overCapacity?: boolean;
  status: 'normal' | 'warning' | 'critical';
}

export function buildLocationPath(
  warehouseCode: string,
  name: string,
  parentId: string | null | undefined,
  locations: StockLocation[]
): string {
  const chain: string[] = [name.trim()];
  const visited = new Set<string>();
  let curr = parentId;
  while (curr && !visited.has(curr)) {
    visited.add(curr);
    const parent = locations.find(l => l.id === curr);
    if (!parent) break;
    chain.unshift(parent.name);
    curr = parent.parentId;
  }
  return `${warehouseCode} / ${chain.join(' / ')}`;
}

export function getDescendantLocationIds(rootId: string, locations: StockLocation[]): string[] {
  const result: string[] = [rootId];
  const queue: string[] = [rootId];
  const seen = new Set<string>([rootId]);
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const loc of locations) {
      if (loc.parentId === current && !seen.has(loc.id)) {
        seen.add(loc.id);
        result.push(loc.id);
        queue.push(loc.id);
      }
    }
  }
  return result;
}

export function buildLocationTree(
  warehouseId: string,
  locations: StockLocation[],
  stockItems: StockItem[]
): LocationTreeNode[] {
  const whLocations = locations.filter(l => l.warehouseId === warehouseId);
  const byParent = new Map<string, StockLocation[]>();
  for (const loc of whLocations) {
    const key = loc.parentId || '__ROOT__';
    const arr = byParent.get(key) || [];
    arr.push(loc);
    byParent.set(key, arr);
  }

  const buildNode = (loc: StockLocation, depth: number): LocationTreeNode => {
    const kids = (byParent.get(loc.id) || [])
      .sort((a, b) => a.code.localeCompare(b.code))
      .map(child => buildNode(child, depth + 1));

    const directItems = stockItems.filter(si => si.locationId === loc.id && si.quantity > 0);
    const directQty = directItems.reduce((s, i) => s + i.quantity, 0);
    const recursiveQty = directQty + kids.reduce((s, k) => s + k.recursiveQty, 0);
    const skuCount = new Set(directItems.map(i => i.productCode)).size;
    const utilizationPct = loc.capacity > 0 ? Math.round((recursiveQty / loc.capacity) * 100) : 0;

    return { location: loc, depth, directQty, recursiveQty, skuCount, utilizationPct, children: kids };
  };

  return (byParent.get('__ROOT__') || [])
    .sort((a, b) => a.code.localeCompare(b.code))
    .map(root => buildNode(root, 0));
}

export function flattenLocationTree(nodes: LocationTreeNode[]): LocationTreeNode[] {
  const flat: LocationTreeNode[] = [];
  const visit = (list: LocationTreeNode[]) => {
    for (const n of list) {
      flat.push(n);
      if (n.children.length > 0) visit(n.children);
    }
  };
  visit(nodes);
  return flat;
}

export function computeWarehouseUtilization(
  warehouses: Warehouse[],
  locations: StockLocation[],
  stockItems: StockItem[],
  parts: StokKarti[],
  warnPct = 85
): WarehouseUtilizationSummary[] {
  const partPriceMap = new Map(parts.map(p => [p.productCode, p.purchasePrice || 0]));

  return warehouses.map(warehouse => {
    const whLocs = locations.filter(l => l.warehouseId === warehouse.id);
    const rootLocs = whLocs.filter(l => !l.parentId);
    const whItems = stockItems.filter(si => si.warehouseId === warehouse.id && si.quantity > 0);
    const totalQty = whItems.reduce((s, i) => s + i.quantity, 0);
    const distinctSkuCount = new Set(whItems.map(i => i.productCode)).size;
    const totalValue = whItems.reduce(
      (s, i) => s + i.quantity * (i.unitCost || partPriceMap.get(i.productCode) || 0),
      0
    );
    const effectiveCap = warehouse.totalCapacity > 0
      ? warehouse.totalCapacity
      : rootLocs.reduce((s, l) => s + l.capacity, 0);
    const capacityAvailable = effectiveCap > 0;
    const utilizationPct = capacityAvailable ? Math.round((totalQty / effectiveCap) * 100) : 0;
    const overCapacity = capacityAvailable && totalQty > effectiveCap;
    const status = utilizationPct >= 95 ? 'critical' : utilizationPct >= warnPct ? 'warning' : 'normal';

    return {
      warehouse,
      locationCount: whLocs.length,
      totalQty,
      distinctSkuCount,
      totalValue,
      utilizationPct,
      capacityAvailable,
      overCapacity,
      status
    };
  });
}
