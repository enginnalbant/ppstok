import type {
  IntegrationOutboxEvent,
  InventoryLedgerEntry,
  StockItem,
  StockReceipt,
  StokKarti
} from '../../models';
import type { NormalizedCurrency } from './currency.utils';

export const FIRESTORE_TX_MAX_WRITES = 500;
export const SAFE_TX_WRITE_BUDGET = 450;
export const WRITES_PER_DISTINCT_RECEIPT_LINE = 4;
export const MAX_DISTINCT_RECEIPT_LINES = Math.floor((SAFE_TX_WRITE_BUDGET - 2) / WRITES_PER_DISTINCT_RECEIPT_LINE);

export type StockCommandCollectionName =
  | 'stockReceipts'
  | 'stockItems'
  | 'stoklar'
  | 'inventoryLedger'
  | 'integrationOutbox';

export interface DomainWriteOp {
  readonly colName: StockCommandCollectionName;
  readonly id: string;
  readonly data: Record<string, unknown>;
  readonly mode?: 'set' | 'delete';
}

export type ReceiveSourceKind =
  | 'PURCHASE_ORDER'
  | 'SUBCONTRACT'
  | 'FREE_RECEIPT'
  | 'INVENTORY_RECEIPT';

export interface ReceiveStockLineInput {
  readonly partId: string;
  readonly productCode: string;
  readonly productName?: string;
  readonly quantity: number;
  readonly unit: string;
  readonly warehouseId: string;
  readonly locationId: string;
  readonly unitCost?: number;
  readonly currency?: string | null;
  readonly notes?: string;
}

export interface ReceiveStockCommand {
  readonly receiptId: string;
  readonly receiptNumber: string;
  readonly idempotencyKey: string;
  readonly actor: string;
  readonly inventoryScopeId: string;
  readonly nowIso: string;
  readonly sourceKind: ReceiveSourceKind;
  readonly sourceRefId?: string;
  readonly description?: string;
  readonly barcodePrefix?: string;
  readonly maxWriteOps?: number;
  readonly extraReservedWriteOps?: number;
  readonly expectedPartVersions?: Readonly<Record<string, number>>;
  readonly lines: readonly ReceiveStockLineInput[];
}

export interface ReverseStockReceiptCommand {
  readonly originalReceiptId: string;
  readonly reversalReceiptId: string;
  readonly reversalReceiptNumber: string;
  readonly idempotencyKey: string;
  readonly actor: string;
  readonly reason: string;
  readonly inventoryScopeId: string;
  readonly nowIso: string;
  readonly allowNegativeStock?: boolean;
  readonly barcodePrefix?: string;
  readonly maxWriteOps?: number;
  readonly extraReservedWriteOps?: number;
  readonly expectedPartVersions?: Readonly<Record<string, number>>;
}

export interface StockCommandState {
  readonly parts: ReadonlyMap<string, StokKarti>;
  readonly stockItems: ReadonlyMap<string, StockItem>;
  readonly receipts: ReadonlyMap<string, StockReceipt>;
}

export type CommandExecutionStatus = 'APPLIED' | 'IDEMPOTENT_REPLAY';

export interface ReceiveStockCommandResult {
  readonly status: CommandExecutionStatus;
  readonly receipt: StockReceipt;
  readonly payloadFingerprint: string;
  readonly updatedParts: readonly StokKarti[];
  readonly updatedStockItems: readonly StockItem[];
  readonly ledgerEntries: readonly InventoryLedgerEntry[];
  readonly outboxEvents: readonly IntegrationOutboxEvent[];
  readonly writeOps: readonly DomainWriteOp[];
  readonly estimatedWriteOps: number;
}

export interface ReverseStockReceiptResult {
  readonly status: CommandExecutionStatus;
  readonly originalReceipt: StockReceipt;
  readonly reversalReceipt: StockReceipt;
  readonly payloadFingerprint: string;
  readonly updatedParts: readonly StokKarti[];
  readonly updatedStockItems: readonly StockItem[];
  readonly ledgerEntries: readonly InventoryLedgerEntry[];
  readonly outboxEvents: readonly IntegrationOutboxEvent[];
  readonly writeOps: readonly DomainWriteOp[];
  readonly estimatedWriteOps: number;
}

export interface NormalizedReceiveLine {
  readonly partId: string;
  readonly productCode: string;
  readonly quantity: number;
  readonly unit: string;
  readonly warehouseId: string;
  readonly locationId: string;
  readonly unitCost: number;
  readonly currency: NormalizedCurrency;
  readonly notes: string;
}

export function buildStockItemDocId(partId: string, locationId: string): string {
  return `si_${partId}_${locationId}`;
}

export function readRecordVersion(record: Record<string, unknown> | null | undefined): number {
  const raw = Number(record?.['version'] ?? 0);
  return Number.isInteger(raw) && raw >= 0 ? raw : 0;
}

function fnv1aHex(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function computeCommandFingerprint(payload: unknown): string {
  const canonical = JSON.stringify(payload);
  const h1 = fnv1aHex(canonical, 0x811c9dc5);
  const h2 = fnv1aHex(`${canonical.length}:${canonical}`, 0x9e3779b1);
  return `fp_${h1}${h2}_${canonical.length}`;
}

export function findReceiptByIdempotencyKey(
  receipts: ReadonlyMap<string, StockReceipt>,
  idempotencyKey: string
): StockReceipt | undefined {
  for (const receipt of receipts.values()) {
    if (receipt.idempotencyKey === idempotencyKey) return receipt;
  }
  return undefined;
}
