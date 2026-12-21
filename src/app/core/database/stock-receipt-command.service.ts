import { Injectable, inject } from '@angular/core';
import { assertAccess } from '../domain/access-control.utils';
import { planReceiveStockCommand } from '../domain/receive-stock.command';
import { planReverseStockReceiptCommand } from '../domain/reverse-stock-receipt.command';
import { planStockLifecycleCommand } from '../domain/stock-lifecycle.command';
import type {
  StockLifecycleCommand,
  StockLifecycleCommandResult
} from '../domain/stock-lifecycle-command.types';
import {
  buildStockItemDocId,
  type ReceiveStockCommand,
  type ReceiveStockCommandResult,
  type ReverseStockReceiptResult
} from '../domain/stock-receipt-command.types';
import { AuthService } from './auth.service';
import type { AtomicWriteOperation } from './firestore-helpers';
import { runAtomicDomainCommandTx } from './firestore-receipt-tx.utils';
import { InventoryDbService } from './inventory-db.service';

export interface ExecuteReceiveStockRequest {
  readonly receiptId: string;
  readonly idempotencyKey: string;
  readonly sourceKind: ReceiveStockCommand['sourceKind'];
  readonly sourceRefId?: string;
  readonly description?: string;
  readonly barcodePrefix?: string;
  readonly nowIso?: string;
  readonly receiptPrefix?: string;
  readonly expectedPartVersions?: Readonly<Record<string, number>>;
  readonly lines: ReceiveStockCommand['lines'];
  readonly extraOps?: readonly AtomicWriteOperation[];
}

export interface ExecuteReverseReceiptRequest {
  readonly originalReceiptId: string;
  readonly reversalReceiptId: string;
  readonly idempotencyKey: string;
  readonly reason: string;
  readonly allowNegativeStock?: boolean;
  readonly barcodePrefix?: string;
  readonly nowIso?: string;
  readonly expectedPartVersions?: Readonly<Record<string, number>>;
}

export interface ExecuteStockLifecycleRequest {
  readonly kind: StockLifecycleCommand['kind'];
  readonly receiptId: string;
  readonly idempotencyKey: string;
  readonly sourceRefId?: string;
  readonly description?: string;
  readonly barcodePrefix?: string;
  readonly nowIso?: string;
  readonly receiptPrefix?: string;
  readonly expectedPartVersions?: Readonly<Record<string, number>>;
  readonly lines: StockLifecycleCommand['lines'];
  readonly extraOps?: readonly AtomicWriteOperation[];
}

function formatReceiptNo(prefix: string, year: number, seq: number): string {
  return `${prefix}-${year}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

@Injectable({ providedIn: 'root' })
export class StockReceiptCommandService {
  private readonly auth = inject(AuthService);
  private readonly invDb = inject(InventoryDbService);

  async executeReceive(req: ExecuteReceiveStockRequest): Promise<ReceiveStockCommandResult> {
    const scopeId = this.invDb.activeInventoryScopeId();
    assertAccess(this.auth.buildAccessContext(scopeId), 'write_stock');
    const actor = this.auth.resolveVerifiedActor();
    const nowIso = req.nowIso || new Date().toISOString();
    const year = Number(nowIso.slice(0, 4)) || new Date().getFullYear();
    const extraOps = req.extraOps ?? [];
    const fallbackSeq = this.invDb.inventoryCounters().find(c => c.year === year)?.lastSeq ?? 0;

    return await runAtomicDomainCommandTx<ReceiveStockCommandResult>({
      year, fallbackSeq,
      partIds: req.lines.map(l => l.partId),
      stockItemIds: req.lines.map(l => buildStockItemDocId(l.partId, l.locationId)),
      receiptIds: [req.receiptId], cachedReceipts: this.invDb.stockReceipts(), nowIso,
      plan: (liveState, nextSeq) => {
        const result = planReceiveStockCommand({
          receiptId: req.receiptId, receiptNumber: formatReceiptNo(req.receiptPrefix || 'STK-HRK', year, nextSeq),
          idempotencyKey: req.idempotencyKey, actor, inventoryScopeId: scopeId, nowIso,
          sourceKind: req.sourceKind, sourceRefId: req.sourceRefId, description: req.description,
          barcodePrefix: req.barcodePrefix, extraReservedWriteOps: 1 + extraOps.length,
          expectedPartVersions: req.expectedPartVersions, lines: req.lines
        }, liveState);
        const ops: AtomicWriteOperation[] = result.status === 'IDEMPOTENT_REPLAY' ? [] : [...result.writeOps.map(op => ({ ...op })), ...extraOps];
        return { status: result.status, ops, result };
      }
    });
  }

  async executeLifecycle(req: ExecuteStockLifecycleRequest): Promise<StockLifecycleCommandResult> {
    const scopeId = this.invDb.activeInventoryScopeId();
    assertAccess(this.auth.buildAccessContext(scopeId), 'write_stock');
    const actor = this.auth.resolveVerifiedActor();
    const nowIso = req.nowIso || new Date().toISOString();
    const year = Number(nowIso.slice(0, 4)) || new Date().getFullYear();
    const extraOps = req.extraOps ?? [];
    const fallbackSeq = this.invDb.inventoryCounters().find(c => c.year === year)?.lastSeq ?? 0;
    const stockItemIds = req.lines.flatMap(l => {
      const ids = [buildStockItemDocId(l.partId, l.locationId)];
      if (l.targetLocationId) ids.push(buildStockItemDocId(l.partId, l.targetLocationId));
      return ids;
    });

    return await runAtomicDomainCommandTx<StockLifecycleCommandResult>({
      year, fallbackSeq,
      partIds: req.lines.map(l => l.partId), stockItemIds,
      receiptIds: [req.receiptId], cachedReceipts: this.invDb.stockReceipts(), nowIso,
      plan: (liveState, nextSeq) => {
        const result = planStockLifecycleCommand({
          kind: req.kind, receiptId: req.receiptId,
          receiptNumber: formatReceiptNo(req.receiptPrefix || 'STK-HRK', year, nextSeq),
          idempotencyKey: req.idempotencyKey, actor, inventoryScopeId: scopeId, nowIso,
          sourceRefId: req.sourceRefId, description: req.description,
          barcodePrefix: req.barcodePrefix, extraReservedWriteOps: 1 + extraOps.length,
          expectedPartVersions: req.expectedPartVersions, lines: req.lines
        }, liveState);
        const ops: AtomicWriteOperation[] = result.status === 'IDEMPOTENT_REPLAY' ? [] : [...result.writeOps.map(op => ({ ...op })), ...extraOps];
        return { status: result.status, ops, result };
      }
    });
  }

  async executeReverse(req: ExecuteReverseReceiptRequest): Promise<ReverseStockReceiptResult> {
    const scopeId = this.invDb.activeInventoryScopeId();
    assertAccess(this.auth.buildAccessContext(scopeId), 'reverse_receipt');
    const actor = this.auth.resolveVerifiedActor();
    const nowIso = req.nowIso || new Date().toISOString();
    const year = Number(nowIso.slice(0, 4)) || new Date().getFullYear();
    const fallbackSeq = this.invDb.inventoryCounters().find(c => c.year === year)?.lastSeq ?? 0;
    const cachedOrig = this.invDb.stockReceipts().find(r => r.id === req.originalReceiptId);
    const origLines = cachedOrig?.lines ?? [];

    return await runAtomicDomainCommandTx<ReverseStockReceiptResult>({
      year, fallbackSeq,
      partIds: origLines.map(l => l.partId),
      stockItemIds: origLines.map(l => buildStockItemDocId(l.partId, l.locationId || 'loc_wh1_a1')),
      receiptIds: [req.originalReceiptId, req.reversalReceiptId],
      cachedReceipts: this.invDb.stockReceipts(), nowIso,
      plan: (liveState, nextSeq) => {
        const result = planReverseStockReceiptCommand({
          originalReceiptId: req.originalReceiptId, reversalReceiptId: req.reversalReceiptId,
          reversalReceiptNumber: formatReceiptNo('STK-TRS', year, nextSeq),
          idempotencyKey: req.idempotencyKey, actor, reason: req.reason,
          inventoryScopeId: scopeId, nowIso, allowNegativeStock: req.allowNegativeStock,
          barcodePrefix: req.barcodePrefix, expectedPartVersions: req.expectedPartVersions
        }, liveState);
        const ops: AtomicWriteOperation[] = result.status === 'IDEMPOTENT_REPLAY' ? [] : result.writeOps.map(op => ({ ...op }));
        return { status: result.status, ops, result };
      }
    });
  }
}
