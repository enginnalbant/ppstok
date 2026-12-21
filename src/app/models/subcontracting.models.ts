export interface SubcontractingWork {
  id: string;
  ownerId?: string;
  fasonNo?: string;
  cariFasonNo?: string;
  productName: string;
  productCode?: string;
  quantity: number;
  receivedQty?: number;
  unit?: string;
  unitPrice?: number;
  currency?: '₺' | '$' | '€';
  subcontractorId: string;
  subcontractorName?: string;
  sentDate?: string;
  expectedDate?: string;
  receivedDate?: string;
  status: 'GÖNDERİLDİ' | 'İŞLEMEDE' | 'TESLİM ALINDI' | 'İPTAL' | string;
  notes?: string;
  [key: string]: any;
}

export interface SubcontractingOrder {
  id?: string;
  fasonNo: string;
  cariFasonNo?: string;
  subcontractorId?: string;
  subcontractorName: string;
  items: SubcontractingWork[];
  [key: string]: any;
}

export interface CariFasonFiyatHistory {
  price: number;
  currency?: '₺' | '$' | '€';
  date: string;
  note?: string;
}

export interface CariFasonFiyat {
  id: string;
  ownerId?: string;
  cariId: string;
  cariName: string;
  productCode: string;
  productName: string;
  price: number;
  currency: '₺' | '$' | '€';
  lastUpdated: string;
  history?: CariFasonFiyatHistory[];
  [key: string]: any;
}
