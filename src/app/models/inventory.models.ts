export type StokHareketiType = 'Giriş' | 'Çıkış' | 'Transfer' | 'Fire/Hurda' | 'İade' | 'Düzeltme';
export type DuplicateScanPolicy = 'ignore' | 'warn' | 'confirm';
export type DuplicatePolicy = DuplicateScanPolicy | 'allow' | 'increment' | 'block' | string;
export type InventorySubView =
  | 'overview' | 'products' | 'receipts' | 'warehouses' | 'locations' | 'categories'
  | 'suppliers' | 'quotations' | 'movements' | 'ledger' | 'events' | 'barcodes' | 'reconciliation' | 'settings' | string;
export type InventoryOperationType =
  | 'RECEIVE' | 'ISSUE' | 'ADJUST' | 'TRANSFER' | 'RESERVE' | 'RELEASE_RESERVE' | 'RECONCILE';
export type InventoryEventType = string;
export type BarcodeEntityType = 'part' | 'stock_item' | 'location' | 'warehouse' | 'receipt' | string;
export type DashboardWidgetId = string;

export interface StokKarti {
  id: string;
  ownerId?: string;
  inventoryScopeId?: string;
  productCode: string;
  productName: string;
  unit: string;
  safetyStock: number;
  initialQty?: number;
  notes?: string;
  barcode?: string;
  image?: string;
  targetCariId?: string;
  purchasePrice?: number;
  sellingPrice?: number;
  category?: string;
  categoryId?: string;
  warehouseId?: string;
  locationId?: string;
  tags?: string[];
  active?: boolean;
  [key: string]: any;
}

export interface StokHareketi {
  id: string;
  ownerId?: string;
  inventoryScopeId?: string;
  date: string;
  fisNo: string;
  type: StokHareketiType | string;
  productCode: string;
  productName: string;
  quantity: number;
  location?: string;
  warehouseId?: string;
  personel?: string;
  notes?: string;
  receiptId?: string;
  [key: string]: any;
}

export interface StokSayimRapor {
  id: string;
  ownerId?: string;
  date: string;
  personel?: string;
  notes?: string;
  updatedCount?: number;
  createdCount?: number;
  items?: any[];
  [key: string]: any;
}

export interface PartCategory {
  id: string;
  ownerId?: string;
  name: string;
  parentId?: string | null;
  pathString: string;
  description?: string;
  code?: string;
  [key: string]: any;
}

export interface Warehouse {
  id: string;
  ownerId?: string;
  code?: string;
  name?: string;
  address?: string;
  manager?: string;
  totalCapacity?: number;
  active?: boolean;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface StockLocation {
  id: string;
  ownerId?: string;
  warehouseId: string;
  parentId?: string | null;
  code: string;
  name: string;
  pathString: string;
  locationType: 'zone' | 'aisle' | 'rack' | 'shelf' | 'bin' | 'staging' | string;
  capacity: number;
  barcode?: string;
  structural?: boolean;
  [key: string]: any;
}

export interface StockItem {
  id: string;
  ownerId?: string;
  inventoryScopeId?: string;
  partId: string;
  productCode: string;
  productName?: string;
  warehouseId: string;
  locationId: string;
  quantity: number;
  reservedQty: number;
  status: 'OK' | 'ATTENTION' | 'DAMAGED' | 'QUARANTINED' | 'RETURNED' | string;
  unitCost?: number;
  barcode?: string;
  batchCode?: string;
  serial?: string;
  updatedAt: string;
  [key: string]: any;
}
