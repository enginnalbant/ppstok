import type {
  IntegrationOutboxEvent,
  InventoryLedgerEntry,
  StockItem,
  StockReceipt,
  StokKarti
} from '../../models';
import type {
  CommandExecutionStatus,
  DomainWriteOp
} from './stock-receipt-command.types';

export type StockLifecycleKind =
  | 'ISSUE'
  | 'TRANSFER'
  | 'RESERVE'
  | 'RELEASE_RESERVE'
  | 'ADJUST'
  | 'RETURN';

export type StockReturnDirection = 'SUPPLIER_OUT' | 'CUSTOMER_IN';

export interface StockLifecycleLineInput {
  readonly partId: string;
  readonly productCode: string;
  readonly quantity: number;
  readonly unit: string;
  readonly warehouseId: string;
  readonly locationId: string;
  readonly targetWarehouseId?: string;
  readonly targetLocationId?: string;
  readonly countedQty?: number;
  readonly returnDirection?: StockReturnDirection;
  readonly notes?: string;
}

export interface StockLifecycleCommand {
  readonly kind: StockLifecycleKind;
  readonly receiptId: string;
  readonly receiptNumber: string;
  readonly idempotencyKey: string;
  readonly actor: string;
  readonly inventoryScopeId: string;
  readonly nowIso: string;
  readonly sourceRefId?: string;
  readonly description?: string;
  readonly barcodePrefix?: string;
  readonly maxWriteOps?: number;
  readonly extraReservedWriteOps?: number;
  readonly expectedPartVersions?: Readonly<Record<string, number>>;
  readonly lines: readonly StockLifecycleLineInput[];
}

export interface StockLifecycleCommandResult {
  readonly status: CommandExecutionStatus;
  readonly kind: StockLifecycleKind;
  readonly receipt: StockReceipt;
  readonly payloadFingerprint: string;
  readonly updatedParts: readonly StokKarti[];
  readonly updatedStockItems: readonly StockItem[];
  readonly ledgerEntries: readonly InventoryLedgerEntry[];
  readonly outboxEvents: readonly IntegrationOutboxEvent[];
  readonly writeOps: readonly DomainWriteOp[];
  readonly estimatedWriteOps: number;
}
