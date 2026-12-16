export interface PartCategory {
  id: string;
  name: string;
  parentId?: string | null;
  pathString: string;
  description?: string;
}

export interface PartAttribute {
  key: string;
  value: string;
  unit?: string;
}

export interface PartAttachment {
  id: string;
  name: string;
  url: string;
  type: 'datasheet' | 'spec' | 'image' | 'other';
  addedAt: string;
}

export type StockItemStatus = 'OK' | 'ATTENTION' | 'DAMAGED' | 'QUARANTINED' | 'RETURNED';

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  address?: string;
  manager?: string;
  totalCapacity: number;
  active: boolean;
  notes?: string;
}

export interface StockLocation {
  id: string;
  warehouseId: string;
  parentId?: string | null;
  code: string;
  name: string;
  pathString: string;
  locationType: 'zone' | 'aisle' | 'rack' | 'shelf' | 'bin' | 'staging';
  capacity: number;
  barcode?: string;
  structural?: boolean;
}

/**
 * Location-scoped StockItem adapted from InvenTree stock.models.StockItem.
 * Dormant extension hooks (batch, serial, expiryDate, fifoPriority) are typed
 * for future lot/serial/FIFO/FEFO activation without activating those workflows today.
 */
export interface StockItem {
  id: string;
  partId: string;
  productCode: string;
  productName: string;
  warehouseId: string;
  locationId: string;
  quantity: number;
  reservedQty: number;
  status: StockItemStatus;
  unitCost?: number;
  barcode?: string;
  updatedAt: string;
  /** Explicit inventory scope membership ID. */
  inventoryScopeId?: string;
  trackingExtension?: {
    batch?: string;
    serial?: string;
    expiryDate?: string;
    allocationStrategy?: 'FIFO' | 'FEFO' | 'MANUAL';
  };
}

export interface SupplierPricePoint {
  date: string;
  unitPrice: number;
  currency: '₺' | '$' | '€';
  minQty?: number;
  sourceRef?: string;
}

export interface SupplierPart {
  id: string;
  cariId: string;
  cariName: string;
  partId: string;
  productCode: string;
  productName: string;
  supplierSku: string;
  manufacturer?: string;
  mpn?: string;
  unitPrice: number;
  currency: '₺' | '$' | '€';
  leadTimeDays: number;
  minOrderQty?: number;
  primary?: boolean;
  lastUpdated: string;
  priceHistory: SupplierPricePoint[];
}

export interface PurchaseQuotationSlot {
  slotIndex: 1 | 2 | 3;
  cariId: string;
  supplierName: string;
  unitPrice: number;
  currency: '₺' | '$' | '€';
  leadTimeDays: number;
  validUntil?: string;
  note?: string;
}

export interface PurchaseQuotationComparison {
  id: string;
  partId: string;
  productCode: string;
  productName: string;
  requestedQty: number;
  createdAt: string;
  updatedAt: string;
  status: 'Taslak' | 'Değerlendirmede' | 'Onaylandı' | 'Siparişe Dönüştü';
  historicalAvgPrice?: number;
  selectedSlotIndex?: 1 | 2 | 3 | null;
  quotes: PurchaseQuotationSlot[]; // Enforced max 3 quotations per item
  notes?: string;
}

export type InventoryOperationType =
  | 'RECEIVE'
  | 'ISSUE'
  | 'ADJUST'
  | 'TRANSFER'
  | 'RESERVE'
  | 'RELEASE_RESERVE'
  | 'RECONCILE';

export interface InventoryLedgerEntry {
  id: string;
  transactionId: string;
  idempotencyKey: string;
  operationType: InventoryOperationType;
  partId: string;
  productCode: string;
  productName: string;
  quantityDelta: number;
  previousQty: number;
  resultingQty: number;
  sourceLocationId?: string | null;
  destinationLocationId?: string | null;
  timestamp: string;
  actor: string;
  documentRef?: string;
  reason?: string;
  unitCost?: number;
  inventoryScopeId?: string;
}
