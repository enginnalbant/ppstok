export interface NoteNotebook {
  id: string;
  name: string;
  color?: string;
}

export interface PlanningNote {
  id: string;
  notebookId: string;
  title: string;
  content: string;
  date: string;
}

export interface PlanningTodo {
  id: string;
  title: string;
  checked: boolean;
  priority: 'Kritik' | 'Yüksek' | 'Normal' | 'Düşük';
  date: string;
  category?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:MM
  endTime?: string; // HH:MM
  notes?: string;
  category: 'Toplantı' | 'Tedarik' | 'Ödeme' | 'Diğer';
}

export interface PlanningReminder {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  notes?: string;
  status: 'Active' | 'Completed' | 'Expired';
}

export interface Bookmark {
  id: string;
  title: string;
  url: string;
  category: string;
  icon?: string;
}

export interface JobShipment {
  id: string;
  trackingNo: string;
  carrierName: string;
  driverName: string;
  driverPhone: string;
  plateNo: string;
  origin: string;
  destination: string;
  cargoDetails: string;
  estimatedDeliveryDate: string;
  actualDeliveryDate?: string;
  status: 'Açık' | 'Hazırlanıyor' | 'Sevk Edildi' | 'Teslim Edildi' | 'Yolda' | 'Kalite Kontrolde' | 'İptal Edildi';
  notes?: string;
  // Excel/CSV import specific fields
  faturaAdresi?: string;
  sevkiyatAdresi?: string;
  person?: string;
  createdAt?: string;
  total?: string;
  orderStatus?: string;
  customerApproval?: string;
  paymentStatus?: string;
  adminApproval?: string;
  isExcelImport?: boolean;
  isInternational?: boolean;
  checkedCheckpoints?: Record<string, boolean>;
}

export interface Sablon {
  id: string;
  title: string;
  category: string;
  translations: {
    id: string;
    language: string;
    content: string;
  }[];
}
