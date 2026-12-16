import type { PartAttachment, PartAttribute } from './inventory-engine.models';

export interface StokKarti {
  id: string;
  productCode: string;
  productName: string;
  unit: string;
  safetyStock: number;
  initialQty: number;
  notes?: string;
  barcode?: string;
  image?: string;
  targetCariId?: string;
  purchasePrice?: number;
  sellingPrice?: number;
  category?: string;
  tags?: string[];
  sku?: string;
  manufacturer?: string;
  mpn?: string;
  description?: string;
  categoryId?: string;
  variantOfId?: string;
  maxStock?: number;
  archived?: boolean;
  reservedQty?: number;
  defaultLocationId?: string;
  specs?: string;
  customAttributes?: PartAttribute[];
  attachments?: PartAttachment[];
  relatedPartIds?: string[];
  /** True when stored purely as an AI/OCR/Camera reference catalog entry (hidden from active Stock page). */
  catalogOnly?: boolean;
  /** True once activated into live inventory via camera scan or explicit stock creation. */
  enteredViaCamera?: boolean;
  /** ISO timestamp when this stock card was activated into live inventory. */
  activatedAt?: string;
  /** Explicit active inventory scope ID (separates fresh camera inventory from untouched legacy stock). */
  inventoryScopeId?: string;
}

export type StokHareketiType = 'Giriş' | 'Çıkış' | 'Transfer' | 'Fire/Hurda' | 'İade' | 'Düzeltme';

export interface StokHareketi {
  id: string;
  date: string;
  fisNo: string;
  type: StokHareketiType;
  productCode: string;
  productName: string;
  quantity: number;
  location: string;
  personel: string;
  notes?: string;
  receiptId?: string;
  transactionAt?: string;
  direction?: 'IN' | 'OUT' | 'ADJUST';
  previousQty?: number;
  resultingQty?: number;
  unit?: string;
  lineIndex?: number;
  status?: 'COMPLETED' | 'REVERSED';
  inventoryScopeId?: string;
}

export interface StockReceiptLine {
  id: string;
  receiptId: string;
  partId: string;
  productCode: string;
  productName: string;
  barcode?: string;
  quantity: number;
  countedQty?: number;
  unit: string;
  movementDirection: 'IN' | 'OUT' | 'ADJUST';
  previousBalance: number;
  resultingBalance: number;
  quantityDelta: number;
  unitCost?: number;
  movementId: string;
  ledgerEntryId: string;
  createdAt: string;
}

export interface StockReceipt {
  id: string;
  receiptNumber: string;
  movementType: StokHareketiType;
  transactionDate: string;
  displayDateTime: string;
  description: string;
  status: 'COMPLETED' | 'REVERSED';
  warehouseId: string | null;
  warehouseDisabled: boolean;
  responsiblePersonnelId: string | null;
  personnelDisabled: boolean;
  itemCount: number;
  totalQuantity: number;
  idempotencyKey: string;
  lines: StockReceiptLine[];
  createdAt: string;
  createdBy: string;
  inventoryScopeId?: string;
}

export interface InventoryCounter {
  id: string;
  year: number;
  lastSeq: number;
  updatedAt: string;
}

export interface AutoReorderItem {
  productName: string;
  productCode?: string;
  currentStock: number;
  safetyStock: number;
  requisitionQty: number;
  plannedQty: number;
  pendingOrderQty: number;
  totalCoverage: number;
  shortageQty: number;
  suggestedQty: number;
  urgency: 'Kritik' | 'Yüksek' | 'Normal';
  requestor: string;
  notes: string;
  selected: boolean;
}

export interface StokSayimRapor {
  id: string;
  date: string;
  items: {
    id: string;
    productCode: string;
    productName: string;
    previousQty: number;
    newQty: number;
  }[];
  notes?: string;
}
