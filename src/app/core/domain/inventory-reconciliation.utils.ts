/** Read-only historical inventory reconciliation engine (never overwrites balances automatically). */
import type { InventoryLedgerEntry, StockItem, StockReceipt, StokKarti } from '../../models';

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
  readonly isClean: boolean;
  readonly findings: readonly ReconciliationFinding[];
}

export interface ReconciliationSummary {
  readonly isClean: boolean;
  readonly findingCount: number;
  readonly byRootCause: Readonly<Record<string, number>>;
}

export function summarizeReconciliationReport(report: ReconciliationReport): ReconciliationSummary {
  const byRootCause: Record<string, number> = {};
  for (const f of report.findings) byRootCause[f.rootCause] = (byRootCause[f.rootCause] ?? 0) + 1;
  return { isClean: report.findingCount === 0, findingCount: report.findingCount, byRootCause };
}

export function buildInventoryReconciliationReport(
  parts: readonly StokKarti[],
  stockItems: readonly StockItem[],
  ledgerEntries: readonly InventoryLedgerEntry[] = [],
  receipts: readonly StockReceipt[] = []
): ReconciliationReport {
  const findings: ReconciliationFinding[] = [];
  const codeCount = new Map<string, number>();
  const partMap = new Map(parts.map(p => [p.id, p]));
  const locSumByPart = new Map<string, number>();

  for (const p of parts) {
    const code = (p.productCode || '').trim().toUpperCase();
    codeCount.set(code, (codeCount.get(code) ?? 0) + 1);
    const qty = Number(p.initialQty ?? 0);
    if (!Number.isFinite(qty)) {
      findings.push({
        recordId: p.id, productCode: p.productCode, currentValue: 0, expectedValue: 0, difference: 0,
        rootCause: 'invalid_or_missing_quantity', recommendedAction: 'Verify physical count and set valid numeric quantity', status: 'Pending'
      });
    } else if (qty < 0) {
      findings.push({
        recordId: p.id, productCode: p.productCode, currentValue: qty, expectedValue: 0, difference: -qty,
        rootCause: 'negative_historical_balance', recommendedAction: 'Audit historical outgoing movements and issue approved adjustment receipt', status: 'Pending'
      });
    }
  }

  for (const [code, count] of codeCount.entries()) {
    if (code && count > 1) {
      findings.push({
        recordId: `dup:${code}`, productCode: code, currentValue: count, expectedValue: 1, difference: count - 1,
        rootCause: 'duplicate_product_code', recommendedAction: 'Review duplicate SKU cards; merge only with explicit approval', status: 'Pending'
      });
    }
  }

  for (const si of stockItems) {
    locSumByPart.set(si.partId, (locSumByPart.get(si.partId) ?? 0) + Number(si.quantity ?? 0));
    if (!partMap.has(si.partId)) {
      findings.push({
        recordId: si.id, productCode: si.productCode, currentValue: si.quantity, expectedValue: 0, difference: si.quantity,
        rootCause: 'orphaned_stock_item', recommendedAction: 'Link to valid product card or archive orphan record', status: 'Pending'
      });
    }
    if (si.reservedQty < 0 || si.reservedQty > Math.max(0, si.quantity)) {
      findings.push({
        recordId: si.id, productCode: si.productCode, currentValue: si.reservedQty, expectedValue: Math.max(0, si.quantity),
        difference: si.reservedQty - Math.max(0, si.quantity),
        rootCause: 'inconsistent_reservation_total', recommendedAction: 'Reconcile open reservations against physical stock', status: 'Pending'
      });
    }
  }

  for (const [partId, locSum] of locSumByPart.entries()) {
    const part = partMap.get(partId);
    if (!part) continue;
    const cardQty = Number(part.initialQty ?? 0);
    if (Number.isFinite(cardQty) && Math.abs(cardQty - locSum) > 1e-6) {
      findings.push({
        recordId: part.id, productCode: part.productCode, currentValue: cardQty, expectedValue: locSum, difference: cardQty - locSum,
        rootCause: 'part_vs_location_balance_mismatch', recommendedAction: 'Inspect stockItems locations and issue approved reconciliation adjustment', status: 'Pending'
      });
    }
  }

  if (ledgerEntries.length > 0) {
    const ledgerSumByPart = new Map<string, number>();
    const ledgerIds = new Set<string>();
    for (const entry of ledgerEntries) {
      ledgerIds.add(entry.id);
      if (entry.operationType === 'RESERVE' || entry.operationType === 'RELEASE_RESERVE' || entry.operationType === 'TRANSFER') continue;
      ledgerSumByPart.set(entry.partId, (ledgerSumByPart.get(entry.partId) ?? 0) + Number(entry.quantityDelta ?? 0));
    }
    for (const [partId, ledSum] of ledgerSumByPart.entries()) {
      const part = partMap.get(partId);
      if (!part) continue;
      const cardQty = Number(part.initialQty ?? 0);
      if (Number.isFinite(cardQty) && Math.abs(cardQty - ledSum) > 1e-6) {
        findings.push({
          recordId: part.id, productCode: part.productCode, currentValue: cardQty, expectedValue: ledSum, difference: cardQty - ledSum,
          rootCause: 'ledger_vs_part_balance_mismatch', recommendedAction: 'Audit unposted movements against inventoryLedger before issuing counter-entry', status: 'Pending'
        });
      }
    }
    for (const receipt of receipts) {
      if (receipt.status !== 'COMPLETED') continue;
      for (const line of receipt.lines ?? []) {
        if (line.ledgerEntryId && !ledgerIds.has(line.ledgerEntryId)) {
          findings.push({
            recordId: `${receipt.id}:${line.id}`, productCode: line.productCode, currentValue: 0, expectedValue: 1, difference: -1,
            rootCause: 'receipt_ledger_mismatch', recommendedAction: 'Investigate missing inventoryLedger entry for completed receipt line', status: 'Pending'
          });
        }
      }
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    totalInspected: parts.length + stockItems.length + ledgerEntries.length + receipts.length,
    findingCount: findings.length,
    isClean: findings.length === 0,
    findings
  };
}
