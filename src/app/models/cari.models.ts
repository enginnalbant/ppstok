export interface Cari {
  id: string;
  ownerId?: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  taxNo?: string;
  taxOffice?: string;
  authorizedPerson?: string;
  type?: string;
  category?: string;
  currency?: '₺' | '$' | '€' | string;
  notes?: string;
  vadeDays?: number;
  iban?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface CariMovement {
  id: string;
  ownerId?: string;
  cariId: string;
  date: string;
  dueDate?: string;
  type: string;
  amount: number;
  currency?: '₺' | '$' | '€' | string;
  description?: string;
  documentNo?: string;
  direction: 'A' | 'B';
  orderId?: string;
  fasonId?: string;
  notes?: string;
  createdAt?: string;
  [key: string]: any;
}

export interface MutabakatRecord {
  id: string;
  ownerId?: string;
  cariId: string;
  period: string;
  ourBalance: number;
  supplierBalance: number;
  status: 'MUTABIK' | 'FARK VAR' | 'BEKLEMEDE' | string;
  notes?: string;
  updateDate: string;
  currency?: string;
  contactName?: string;
  [key: string]: any;
}
