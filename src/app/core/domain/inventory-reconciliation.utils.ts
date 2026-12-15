/** Read-only historical inventory reconciliation engine (never overwrites balances automatically). */
import type { StockItem, StokKarti } from '../../models';

export type ReconciliationStatus = 'Pending' | 'Approved' | 'Corrected';

export interface ReconciliationFinding {
  readonly recordId: string;
  readonly productCode: string;
  readonly currentValue: number;
  readonly expectedValue: number;
  readonly difference: number;
  readonly rootCause: string;
  readonly recommendedAction: string;
  readonly status: ReconciliationStatus;
}

export interface ReconciliationReport {
  readonly generatedAt: string;
  readonly totalInspected: number;
  readonly findingCount: number;
  readonly findings: readonly ReconciliationFinding[];
}

export function buildInventoryReconciliationReport(
  parts: readonly StokKarti[],
  stockItems: readonly StockItem[]
): ReconciliationReport {
  const findings: ReconciliationFinding[] = [];
  const codeCount = new Map<string, number>();
  const partIds = new Set(parts.map((p) => p.id));

  for (const p of parts) {
    const code = (p.productCode || '').trim().toUpperCase();
    codeCount.set(code, (codeCount.get(code) ?? 0) + 1);
    const qty = Number(p.initialQty ?? 0);
    if (!Number.isFinite(qty)) {
      findings.push({
        recordId: p.id, productCode: p.productCode, currentValue: 0, expectedValue: 0, difference: 0,
        rootCause: 'invalid_or_missing_quantity', recommendedAction: 'Verify physical count and set valid numeric quantity', status: 'Pending',
      });
    } else if (qty < 0) {
      findings.push({
        recordId: p.id, productCode: p.productCode, currentValue: qty, expectedValue: 0, difference: -qty,
        rootCause: 'negative_historical_balance', recommendedAction: 'Audit historical outgoing movements and issue approved adjustment receipt', status: 'Pending',
      });
    }
  }

  for (const [code, count] of codeCount.entries()) {
    if (code && count > 1) {
      findings.push({
        recordId: `dup:${code}`, productCode: code, currentValue: count, expectedValue: 1, difference: count - 1,
        rootCause: 'duplicate_product_code', recommendedAction: 'Review duplicate SKU cards; merge only with explicit approval', status: 'Pending',
      });
    }
  }

  for (const si of stockItems) {
    if (!partIds.has(si.partId)) {
      findings.push({
        recordId: si.id, productCode: si.productCode, currentValue: si.quantity, expectedValue: 0, difference: si.quantity,
        rootCause: 'orphaned_stock_item', recommendedAction: 'Link to valid product card or archive orphan record', status: 'Pending',
      });
    }
    if (si.reservedQty < 0 || si.reservedQty > Math.max(0, si.quantity)) {
      findings.push({
        recordId: si.id, productCode: si.productCode, currentValue: si.reservedQty, expectedValue: Math.max(0, si.quantity),
        difference: si.reservedQty - Math.max(0, si.quantity),
        rootCause: 'inconsistent_reservation_total', recommendedAction: 'Reconcile open reservations against physical stock', status: 'Pending',
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    totalInspected: parts.length + stockItems.length,
    findingCount: findings.length,
    findings,
  };
}
