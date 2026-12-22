/**
 * Extended read-only inventory reconciliation checks (Core Domain Spec 01 §6).
 * Detects cross-scope references, missing ledger refs, duplicate idempotency keys,
 * and unit/precision anomalies without ever mutating business records.
 */
import type { InventoryLedgerEntry, StockItem, StockReceipt, StokKarti } from '../../models';
import {
  buildInventoryReconciliationReport,
  type ReconciliationFinding,
  type ReconciliationReport
} from './inventory-reconciliation.utils';

export interface ExtendedReconciliationOptions {
  readonly requireReceiptLedgerRef?: boolean;
  readonly checkScopes?: boolean;
}

export function buildExtendedInventoryReconciliationReport(
  parts: readonly StokKarti[],
  stockItems: readonly StockItem[],
  ledgerEntries: readonly InventoryLedgerEntry[] = [],
  receipts: readonly StockReceipt[] = [],
  options: ExtendedReconciliationOptions = {}
): ReconciliationReport {
  const base = buildInventoryReconciliationReport(parts, stockItems, ledgerEntries, receipts);
  const findings: ReconciliationFinding[] = [...base.findings];
  const partMap = new Map(parts.map(p => [p.id, p]));
  const checkScopes = options.checkScopes ?? true;
  const requireRef = options.requireReceiptLedgerRef ?? true;

  for (const p of parts) {
    if (!String(p.unit || '').trim()) {
      findings.push({
        recordId: p.id, productCode: p.productCode, currentValue: 0, expectedValue: 1, difference: -1,
        rootCause: 'unsupported_unit_code', recommendedAction: 'Assign explicit unit of measure before allowing new movements', status: 'Pending'
      });
    }
  }

  if (checkScopes) {
    for (const si of stockItems) {
      const part = partMap.get(si.partId);
      if (part?.inventoryScopeId && si.inventoryScopeId && part.inventoryScopeId !== si.inventoryScopeId) {
        findings.push({
          recordId: si.id, productCode: si.productCode, currentValue: 1, expectedValue: 0, difference: 1,
          rootCause: 'cross_scope_reference', recommendedAction: 'Investigate cross-scope stockItem linked to foreign product card', status: 'Pending'
        });
      }
    }
    for (const entry of ledgerEntries) {
      const part = partMap.get(entry.partId);
      if (part?.inventoryScopeId && entry.inventoryScopeId && part.inventoryScopeId !== entry.inventoryScopeId) {
        findings.push({
          recordId: entry.id, productCode: entry.productCode, currentValue: 1, expectedValue: 0, difference: 1,
          rootCause: 'cross_scope_reference', recommendedAction: 'Investigate cross-scope ledger entry', status: 'Pending'
        });
      }
      if (!Number.isFinite(Number(entry.quantityDelta))) {
        findings.push({
          recordId: entry.id, productCode: entry.productCode, currentValue: 0, expectedValue: 0, difference: 0,
          rootCause: 'ledger_quantity_precision_violation', recommendedAction: 'Audit non-finite ledger delta and issue compensating entry', status: 'Pending'
        });
      }
      if (entry.operationType === 'RECEIVE' && Number(entry.quantityDelta) < 0) {
        findings.push({
          recordId: entry.id, productCode: entry.productCode, currentValue: Number(entry.quantityDelta), expectedValue: 0, difference: Number(entry.quantityDelta),
          rootCause: 'ledger_quantity_precision_violation', recommendedAction: 'RECEIVE ledger entries must carry non-negative delta', status: 'Pending'
        });
      }
      if (!entry.receiptId && !entry.referenceId) {
        findings.push({
          recordId: entry.id, productCode: entry.productCode, currentValue: 0, expectedValue: 1, difference: -1,
          rootCause: 'ledger_missing_source_ref', recommendedAction: 'Link historical ledger entry to source receipt or command reference', status: 'Pending'
        });
      }
    }
  }

  const idemSeen = new Map<string, string>();
  for (const r of receipts) {
    const key = (r.idempotencyKey || '').trim();
    if (key) {
      const prev = idemSeen.get(key);
      if (prev && prev !== r.id) {
        findings.push({
          recordId: `${prev}|${r.id}`, productCode: r.receiptNo || r.id, currentValue: 2, expectedValue: 1, difference: 1,
          rootCause: 'duplicate_idempotency_key', recommendedAction: 'Audit duplicate idempotencyKey across distinct receipts', status: 'Pending'
        });
      } else {
        idemSeen.set(key, r.id);
      }
    }
    if (requireRef && r.status === 'COMPLETED') {
      for (const line of r.lines ?? []) {
        if (!line.ledgerEntryId) {
          findings.push({
            recordId: `${r.id}:${line.id}`, productCode: line.productCode, currentValue: 0, expectedValue: 1, difference: -1,
            rootCause: 'receipt_line_missing_ledger_ref', recommendedAction: 'Verify completed receipt line wrote its immutable inventoryLedger entry', status: 'Pending'
          });
        }
      }
    }
  }

  return {
    generatedAt: base.generatedAt,
    totalInspected: base.totalInspected,
    findingCount: findings.length,
    isClean: findings.length === 0,
    findings
  };
}
