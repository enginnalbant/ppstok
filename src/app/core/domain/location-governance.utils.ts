/**
 * Warehouse & Location tree governance and lifecycle checks (Core Domain Spec 02 §2 & §7).
 */
import type { StockItem } from '../../models';

export interface LocationNodeRef {
  readonly id: string;
  readonly inventoryScopeId: string;
  readonly warehouseId: string;
  readonly code: string;
  readonly parentLocationId?: string | null;
  readonly active?: boolean;
}

export interface LocationTreeIssue {
  readonly code: 'DUPLICATE_LOCATION_CODE' | 'LOCATION_TREE_CYCLE' | 'MISSING_PARENT_LOCATION';
  readonly locationId: string;
  readonly message: string;
}

export function validateLocationTree(locations: readonly LocationNodeRef[]): LocationTreeIssue[] {
  const issues: LocationTreeIssue[] = [];
  const byId = new Map(locations.map(l => [l.id, l]));
  const seenCodes = new Map<string, string>();

  for (const loc of locations) {
    const scopeCodeKey = `${loc.inventoryScopeId}::${loc.code.trim().toUpperCase()}`;
    const prev = seenCodes.get(scopeCodeKey);
    if (prev && prev !== loc.id) {
      issues.push({
        code: 'DUPLICATE_LOCATION_CODE',
        locationId: loc.id,
        message: `Aynı kapsamda mükerrer lokasyon kodu: ${loc.code} (${prev}, ${loc.id})`
      });
    } else {
      seenCodes.set(scopeCodeKey, loc.id);
    }

    if (loc.parentLocationId && !byId.has(loc.parentLocationId)) {
      issues.push({
        code: 'MISSING_PARENT_LOCATION',
        locationId: loc.id,
        message: `Üst lokasyon bulunamadı: ${loc.parentLocationId}`
      });
      continue;
    }

    const visited = new Set<string>([loc.id]);
    let cur = loc.parentLocationId;
    while (cur) {
      if (visited.has(cur)) {
        issues.push({
          code: 'LOCATION_TREE_CYCLE',
          locationId: loc.id,
          message: `Lokasyon ağacında döngü tespit edildi (${loc.id} -> ${cur})`
        });
        break;
      }
      visited.add(cur);
      cur = byId.get(cur)?.parentLocationId ?? null;
    }
  }
  return issues;
}

export interface LocationDeactivationCheck {
  readonly allowed: boolean;
  readonly onHandQty: number;
  readonly reservedQty: number;
  readonly reason?: string;
}

export function canDeactivateLocation(
  locationId: string,
  stockItems: readonly StockItem[]
): LocationDeactivationCheck {
  let onHandQty = 0;
  let reservedQty = 0;
  for (const si of stockItems) {
    if (si.locationId !== locationId) continue;
    onHandQty += Number(si.quantity ?? 0);
    reservedQty += Number(si.reservedQty ?? 0);
  }
  if (onHandQty > 0 || reservedQty > 0) {
    return {
      allowed: false,
      onHandQty,
      reservedQty,
      reason: `Lokasyon pasife alınamaz: fiziksel stok ${onHandQty}, rezerve stok ${reservedQty}. Önce transfer ile boşaltın.`
    };
  }
  return { allowed: true, onHandQty: 0, reservedQty: 0 };
}
