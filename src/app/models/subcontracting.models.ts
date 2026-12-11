export interface SubcontractingWork {
  id: string;
  fasonNo?: string;
  cariFasonNo?: string;
  productName: string;
  productCode: string;
  quantity: number;
  receivedQty?: number;
  subcontractorId: string;
  subcontractorName: string;
  sentDate: string;
  expectedDate: string;
  receivedDate?: string;
  status: 'GÖNDERİLDİ' | 'İŞLEMEDE' | 'TESLİM ALINDI' | 'İPTAL';
  notes?: string;
  price?: number;
  currency?: '₺' | '$' | '€';
}

export interface SubcontractingOrder {
  fasonNo: string;
  cariFasonNo?: string;
  subcontractorName: string;
  items: SubcontractingWork[];
}
