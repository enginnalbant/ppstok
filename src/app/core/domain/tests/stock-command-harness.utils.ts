import type {
  IntegrationOutboxEvent,
  InventoryLedgerEntry,
  StockItem,
  StockReceipt,
  StokKarti
} from '../../../models';
import { planReceiveStockCommand } from '../receive-stock.command';
import { planReverseStockReceiptCommand } from '../reverse-stock-receipt.command';
import { planStockLifecycleCommand } from '../stock-lifecycle.command';
import type {
  StockLifecycleCommand,
  StockLifecycleCommandResult
} from '../stock-lifecycle-command.types';
import type {
  DomainWriteOp,
  ReceiveStockCommand,
  ReceiveStockCommandResult,
  ReverseStockReceiptCommand,
  ReverseStockReceiptResult,
  StockCommandState
} from '../stock-receipt-command.types';

export const TEST_SCOPE_ID = 'scope_test_synth_v1';
export const TEST_NOW_ISO = '2026-12-18T10:00:00.000Z';

export function makeSyntheticPart(
  id: string,
  productCode: string,
  initialQty = 0,
  overrides: Partial<StokKarti> = {}
): StokKarti {
  return {
    id,
    inventoryScopeId: TEST_SCOPE_ID,
    productCode,
    productName: `Sentetik Ürün ${productCode}`,
    unit: 'Adet',
    safetyStock: 5,
    initialQty,
    purchasePrice: 100,
    version: 0,
    ...overrides
  };
}

export function makeSyntheticStockItem(
  part: StokKarti,
  warehouseId: string,
  locationId: string,
  quantity: number,
  reservedQty = 0
): StockItem {
  return {
    id: `si_${part.id}_${locationId}`,
    inventoryScopeId: part.inventoryScopeId ?? TEST_SCOPE_ID,
    partId: part.id,
    productCode: part.productCode,
    productName: part.productName,
    warehouseId,
    locationId,
    quantity,
    reservedQty,
    status: 'OK',
    unitCost: part.purchasePrice ?? 0,
    updatedAt: TEST_NOW_ISO
  };
}

export class InMemoryAtomicStockStore {
  parts = new Map<string, StokKarti>();
  stockItems = new Map<string, StockItem>();
  receipts = new Map<string, StockReceipt>();
  ledger = new Map<string, InventoryLedgerEntry>();
  outbox = new Map<string, IntegrationOutboxEvent>();

  constructor(initialParts: StokKarti[] = [], initialStockItems: StockItem[] = []) {
    for (const p of initialParts) this.parts.set(p.id, { ...p });
    for (const s of initialStockItems) this.stockItems.set(s.id, { ...s });
  }

  snapshot(): StockCommandState {
    return {
      parts: new Map(Array.from(this.parts.entries(), ([k, v]) => [k, { ...v }])),
      stockItems: new Map(Array.from(this.stockItems.entries(), ([k, v]) => [k, { ...v }])),
      receipts: new Map(Array.from(this.receipts.entries(), ([k, v]) => [k, { ...v }]))
    };
  }

  private commitAtomic(ops: readonly DomainWriteOp[], failAtOpIndex?: number): void {
    const nextParts = new Map(this.parts);
    const nextStockItems = new Map(this.stockItems);
    const nextReceipts = new Map(this.receipts);
    const nextLedger = new Map(this.ledger);
    const nextOutbox = new Map(this.outbox);

    ops.forEach((op, idx) => {
      if (failAtOpIndex !== undefined && idx === failAtOpIndex) {
        throw new Error(`SIMULATED_PARTIAL_WRITE_FAILURE_AT_OP_${idx}`);
      }
      if (op.colName === 'stoklar') nextParts.set(op.id, op.data as unknown as StokKarti);
      else if (op.colName === 'stockItems') nextStockItems.set(op.id, op.data as unknown as StockItem);
      else if (op.colName === 'stockReceipts') nextReceipts.set(op.id, op.data as unknown as StockReceipt);
      else if (op.colName === 'inventoryLedger') nextLedger.set(op.id, op.data as unknown as InventoryLedgerEntry);
      else if (op.colName === 'integrationOutbox') nextOutbox.set(op.id, op.data as unknown as IntegrationOutboxEvent);
    });

    this.parts = nextParts;
    this.stockItems = nextStockItems;
    this.receipts = nextReceipts;
    this.ledger = nextLedger;
    this.outbox = nextOutbox;
  }

  receive(cmd: ReceiveStockCommand, failAtOpIndex?: number): ReceiveStockCommandResult {
    const res = planReceiveStockCommand(cmd, this.snapshot());
    if (res.status === 'APPLIED') this.commitAtomic(res.writeOps, failAtOpIndex);
    return res;
  }

  reverse(cmd: ReverseStockReceiptCommand, failAtOpIndex?: number): ReverseStockReceiptResult {
    const res = planReverseStockReceiptCommand(cmd, this.snapshot());
    if (res.status === 'APPLIED') this.commitAtomic(res.writeOps, failAtOpIndex);
    return res;
  }

  lifecycle(cmd: StockLifecycleCommand, failAtOpIndex?: number): StockLifecycleCommandResult {
    const res = planStockLifecycleCommand(cmd, this.snapshot());
    if (res.status === 'APPLIED') this.commitAtomic(res.writeOps, failAtOpIndex);
    return res;
  }
}
