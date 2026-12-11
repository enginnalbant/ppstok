export interface Cari {
  id: string;
  name: string;
  phone?: string;
  address?: string;
  taxNo?: string;
  authorizedPerson?: string;
}

export interface CariMovement {
  id: string;
  cariId: string;
  date: string;
  dueDate: string;
  type:
    | 'ALIŞ FATURASI'
    | 'SATIŞ FATURASI'
    | 'ÖDEME'
    | 'TAHSİLAT'
    | 'FASON İŞ'
    | 'İADE'
    | 'İSKONTO'
    | 'BORÇ DEKONTU'
    | 'ALACAK DEKONTU'
    | string;
  amount: number;
  currency: '₺' | '$' | '€';
  description: string;
  documentNo: string;
  direction: 'A' | 'B';
  quantity?: number;
  receivedQty?: number;
  totalQty?: number;
}

export interface MutabakatRecord {
  id: string;
  cariId: string;
  period: string;
  ourBalance: number;
  supplierBalance: number;
  status: 'MUTABIK' | 'FARK VAR' | 'BEKLEMEDE';
  notes?: string;
  updateDate: string;
}

export interface CariFasonFiyatHistory {
  price: number;
  currency: '₺' | '$' | '€';
  date: string;
  note?: string;
}

export interface CariFasonFiyat {
  id: string; // `${cariId}_${productCode}`
  cariId: string;
  cariName: string;
  productCode: string;
  productName: string;
  price: number;
  currency: '₺' | '$' | '€';
  lastUpdated: string;
  history: CariFasonFiyatHistory[];
}
