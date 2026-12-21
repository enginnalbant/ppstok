import type {
  DashboardWidgetId,
  DuplicateScanPolicy,
  InventoryEventType,
  InventoryOperationType,
  StokHareketiType
} from './inventory.models';

export interface SupplierPricePoint {
  date: string;
  price?: number;
  unitPrice?: number;
  currency?: '₺' | '$' | '€' | string;
  minQty?: number;
  sourceRef?: string;
  note?: string;
  [key: string]: any;
}

export interface SupplierPart {
  id: string;
  ownerId?: string;
  cariId?: string;
  cariName?: string;
  partId?: string;
  productCode?: string;
  productName?: string;
  supplierSku?: string;
  unitPrice?: number;
  currency?: '₺' | '$' | '€';
  leadTimeDays?: number;
  moq?: number;
  lastUpdated?: string;
  priceHistory?: SupplierPricePoint[];
  [key: string]: any;
}

export interface PurchaseQuotationSlot {
  cariId?: string;
  cariName?: string;
  supplierName?: string;
  unitPrice?: number;
  currency?: '₺' | '$' | '€';
  leadTimeDays?: number;
  vadeDays?: number;
  notes?: string;
  selected?: boolean;
  [key: string]: any;
}

export interface PurchaseQuotationComparison {
  id: string;
  ownerId?: string;
  partId: string;
  productCode: string;
  productName: string;
  requestedQty: number;
  status: 'Taslak' | 'Değerlendirmede' | 'Onaylandı' | 'Siparişe Dönüştü' | string;
  quotes?: PurchaseQuotationSlot[];
  selectedIndex?: number;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface InventoryLedgerEntry {
  id: string;
  ownerId?: string;
  inventoryScopeId?: string;
  transactionId: string;
  idempotencyKey: string;
  operationType: InventoryOperationType;
  partId: string;
  productCode: string;
  productName?: string;
  warehouseId?: string;
  locationId?: string;
  quantityDelta: number;
  previousQty: number;
  resultingQty: number;
  timestamp: string;
  actor: string;
  reference?: string;
  notes?: string;
  [key: string]: any;
}

export interface InventoryDomainEvent {
  id: string;
  ownerId?: string;
  inventoryScopeId?: string;
  type: InventoryEventType;
  producer: string;
  timestamp: string;
  entityId: string;
  summary: string;
  actor: string;
  severity: 'info' | 'warning' | 'critical' | 'success' | string;
  payload?: Record<string, any>;
  [key: string]: any;
}

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  title?: string;
  visible: boolean;
  order: number;
  size?: string;
  [key: string]: any;
}

export interface InventorySettings {
  id: string;
  ownerId?: string;
  activeInventoryScopeId?: string;
  allowNegativeStock: boolean;
  defaultSafetyStock: number;
  lowStockWarningRatio?: number;
  warehouseCapacityWarningPct?: number;
  barcodePrefix: string;
  defaultActor?: string;
  duplicateWindowMs?: number;
  duplicatePolicy?: DuplicateScanPolicy;
  widgets?: DashboardWidgetConfig[];
  [key: string]: any;
}

export interface StockReceiptLine {
  id?: string;
  partId: string;
  productCode: string;
  productName: string;
  quantity: number;
  unit?: string;
  warehouseId?: string;
  locationId?: string;
  targetWarehouseId?: string;
  targetLocationId?: string;
  unitCost?: number;
  notes?: string;
  [key: string]: any;
}

export interface StockReceipt {
  id: string;
  ownerId?: string;
  inventoryScopeId?: string;
  receiptNumber: string;
  movementType: StokHareketiType | string;
  transactionDate: string;
  description?: string;
  status: 'COMPLETED' | 'REVERSED' | string;
  itemCount: number;
  totalQuantity: number;
  lines?: StockReceiptLine[];
  idempotencyKey: string;
  createdAt: string;
  createdBy: string;
  [key: string]: any;
}
