export interface Delivery {
  id: string;
  date: string;
  quantity: number;
  note?: string;
  documentNo?: string;
  warehouseId?: string;
  [key: string]: any;
}

export interface SiparisKalem {
  id: string;
  productCode: string;
  productName: string;
  quantity: number;
  price?: number;
  unitPrice?: number;
  unit?: string;
  currency?: '₺' | '$' | '€' | string;
  vatRate?: number;
  vatType?: 'excluding' | 'including' | string;
  discountRate?: number;
  tevkifatRate?: string;
  deliveries?: Delivery[];
  notes?: string;
  [key: string]: any;
}

export interface ExchangeRateSnapshot {
  currency: 'TRY' | 'USD' | 'EUR';
  rateToTry: number;
  fxDate: string;
  fxSource: string;
  lockedAt?: string;
}

export interface Siparis {
  id: string;
  ownerId?: string;
  cariId: string;
  date: string;
  orderNo: string;
  cariOrderNo?: string;
  vadeDays?: number;
  currency?: '₺' | '$' | '€';
  notes?: string;
  siparisDurumu?: string;
  isClosed?: boolean;
  cancelled?: boolean;
  expectedDate?: string;
  fxSnapshot?: ExchangeRateSnapshot;
  finalizedAt?: string;
  finalizedPayableAmount?: number;
  finalizedPayableTry?: number;
  items: SiparisKalem[];
  [key: string]: any;
}

export interface PlannedOrderItem {
  id: string;
  productName: string;
  productCode?: string;
  quantity: number;
  price?: number;
  unit?: string;
  quotes?: Array<{ supplier: string; price: number; currency?: string; note?: string; [key: string]: any }>;
  targetCariId?: string;
  notes?: string;
  [key: string]: any;
}

export interface PlannedOrder {
  id: string;
  ownerId?: string;
  title: string;
  plannedDate?: string;
  priority?: 'Düşük' | 'Orta' | 'Yüksek' | 'Kritik';
  currency?: '₺' | '$' | '€';
  notes?: string;
  stage?: 'Draft' | 'Onay Bekliyor' | 'Onaylandı' | 'Siparişe Dönüştürüldü';
  items: PlannedOrderItem[];
  [key: string]: any;
}

export interface Requisition {
  id: string;
  ownerId?: string;
  productName: string;
  productCode?: string;
  quantity: number;
  unit?: string;
  urgency?: 'Kritik' | 'Yüksek' | 'Normal';
  requestor?: string;
  department?: string;
  notes?: string;
  date: string;
  status?: 'Beklemede' | 'Sipariş Geçildi' | 'İptal' | 'Onaylandı' | string;
  listId?: string;
  targetCariId?: string;
  [key: string]: any;
}

export interface RequisitionList {
  id: string;
  name?: string;
  title?: string;
  date?: string;
  items: Array<{ requisitionId?: string; quantity: number; [key: string]: any }>;
  status?: string;
  notes?: string;
  [key: string]: any;
}

export interface AutoReorderItem {
  partId?: string;
  productCode: string;
  productName: string;
  unit?: string;
  currentStock?: number;
  currentQty?: number;
  safetyStock: number;
  requisitionQty?: number;
  plannedQty?: number;
  pendingOrderQty?: number;
  incomingQty?: number;
  totalCoverage?: number;
  shortageQty?: number;
  suggestedQty?: number;
  targetCariId?: string;
  selected?: boolean;
  [key: string]: any;
}
