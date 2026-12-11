export interface Delivery {
  id: string;
  date: string;
  quantity: number;
  note?: string;
}

export interface SiparisKalem {
  id: string;
  productCode: string;
  productName: string;
  quantity: number;
  price: number;
  vatRate: number;
  vatType?: 'excluding' | 'including';
  discountRate?: number;
  tevkifatRate?: string;
  deliveries: Delivery[];
}

export interface Siparis {
  id: string;
  cariId: string;
  date: string;
  orderNo: string;
  cariOrderNo?: string;
  vadeDays: number | null;
  currency: '₺' | '$' | '€';
  notes?: string;
  items: SiparisKalem[];
  cancelled?: boolean;
  siparisDurumu?: string;
  isClosed?: boolean;
}

export interface PlannedOrderItem {
  id: string;
  productName: string;
  productCode?: string;
  quantity: number;
  price: number;
  quotes: { supplier: string; price: number }[];
  targetCariId: string;
}

export interface PlannedOrder {
  id: string;
  title: string;
  plannedDate: string;
  priority: 'Düşük' | 'Orta' | 'Yüksek' | 'Kritik';
  currency: '₺' | '$' | '€';
  notes?: string;
  stage: 'Draft' | 'Onay Bekliyor' | 'Onaylandı' | 'Siparişe Dönüştürüldü';
  items: PlannedOrderItem[];
}

export interface Requisition {
  id: string;
  productName: string;
  productCode?: string;
  quantity: number;
  urgency: 'Kritik' | 'Yüksek' | 'Normal';
  requestor: string;
  notes?: string;
  date: string;
  status: 'Beklemede' | 'Sipariş Geçildi' | 'İptal';
}

export interface RequisitionList {
  id: string;
  name: string;
  items: { requisitionId: string; quantity: number }[];
  quotes?: {
    [requisitionId: string]: { supplier: string; price: number; date: string }[];
  };
}
