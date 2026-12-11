import { DbAuditReport } from '../../../core/database/db-audit.utils';
import {
  Cari,
  CariMovement,
  MutabakatRecord,
  PlannedOrder,
  Requisition,
  Siparis,
  StokHareketi,
  StokKarti,
  SubcontractingWork
} from '../../../models';

export type LocalDbSection = 'stats' | 'explorer' | 'integrity' | 'seeder';

export type LocalDbTableName =
  | 'cariler'
  | 'siparisler'
  | 'stokKartlari'
  | 'subcontractingWorks'
  | 'plannedOrders'
  | 'requisitions'
  | 'cariMovements'
  | 'mutabakatRecords';

export interface DbTablesSnapshot {
  cariler: Cari[];
  siparisler: Siparis[];
  stokKartlari: StokKarti[];
  subcontractingWorks: SubcontractingWork[];
  plannedOrders: PlannedOrder[];
  requisitions: Requisition[];
  cariMovements: CariMovement[];
  mutabakatRecords: MutabakatRecord[];
  stokHareketleri: StokHareketi[];
}

export interface DbTableStat {
  label: string;
  key: string;
  rowCount: number;
  sizeKB: string;
}

export interface DbStorageStats {
  totalKB: string;
  quotaPercentage: string;
  healthScore: number;
  tableStats: DbTableStat[];
}

export function getDbTableRowsFromSnapshot(snapshot: DbTablesSnapshot, tableName: LocalDbTableName): any[] {
  return snapshot[tableName] ?? [];
}

export function filterDbTableRows(rows: any[], rawQuery: string): any[] {
  const query = rawQuery.toLowerCase().trim();
  if (!query) return rows;
  return rows.filter(row =>
    Object.values(row).some(val => {
      if (val === null || val === undefined) return false;
      if (typeof val === 'object') return JSON.stringify(val).toLowerCase().includes(query);
      return String(val).toLowerCase().includes(query);
    })
  );
}

export function computeDbStorageStats(snapshot: DbTablesSnapshot, reports: DbAuditReport[]): DbStorageStats {
  const tables = [
    { key: 'cariler', label: 'Cari Kartları', data: snapshot.cariler },
    { key: 'siparisler', label: 'Siparişler', data: snapshot.siparisler },
    { key: 'stoklar', label: 'Stok Kartları', data: snapshot.stokKartlari },
    { key: 'plannedOrders', label: 'Sipariş Planları', data: snapshot.plannedOrders },
    { key: 'talepler', label: 'Tedarik Talepleri', data: snapshot.requisitions },
    { key: 'fasonIsler', label: 'Fason İşleri', data: snapshot.subcontractingWorks },
    { key: 'cariHareketleri', label: 'Cari Hareketler', data: snapshot.cariMovements },
    { key: 'mutabakatlar', label: 'Mutabakat Kayıtları', data: snapshot.mutabakatRecords },
    { key: 'stokHareketleri', label: 'Stok Hareketleri', data: snapshot.stokHareketleri }
  ];

  let totalBytes = 0;
  const tableStats: DbTableStat[] = tables.map(t => {
    const bytes = JSON.stringify(t.data).length * 2;
    totalBytes += bytes;
    return { label: t.label, key: t.key, rowCount: t.data.length, sizeKB: (bytes / 1024).toFixed(2) };
  });

  const totalKB = (totalBytes / 1024).toFixed(2);
  const quotaPercentage = Math.min(100, (totalBytes / (10 * 1024 * 1024)) * 100).toFixed(2);
  const errors = reports.filter(r => r.severity === 'error').length;
  const warnings = reports.filter(r => r.severity === 'warning').length;
  const healthScore = Math.max(10, Math.min(100, 100 - errors * 15 - warnings * 5));

  return { totalKB, quotaPercentage, healthScore, tableStats };
}

export function buildNewDbRowTemplate(table: LocalDbTableName, today: string): Record<string, any> {
  const newId = 'gen-' + Math.random().toString(36).substring(2, 9);
  const year = new Date().getFullYear();
  const period = today.slice(0, 7);

  switch (table) {
    case 'cariler':
      return { id: newId, name: 'Yeni Tedarikçi Firma', phone: '+90 532 000 0000', address: 'Bursa OSB...', taxNo: '1112223334' };
    case 'stokKartlari':
      return { id: newId, productCode: 'HAM-MAT-01', productName: 'Yeni Kalite Ham Kumaş', unit: 'Kg', safetyStock: 200, initialQty: 1000, barcode: '8680000000001' };
    case 'subcontractingWorks':
      return {
        id: newId, fasonNo: `FS-${year}-0100`, productName: 'Ürün Açıklaması', productCode: 'KOD-99',
        quantity: 500, subcontractorId: 'default-cari', subcontractorName: 'Tedarikçi Adı', sentDate: today,
        expectedDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], status: 'GÖNDERİLDİ'
      };
    case 'siparisler':
      return { id: newId, cariId: 'default-cari', date: today, orderNo: 'SIP-9999', currency: '₺', items: [], siparisDurumu: 'Sipariş Verildi' };
    case 'plannedOrders':
      return { id: newId, title: 'Yeni Çeyrek Planlama', plannedDate: today, priority: 'Orta', currency: '₺', stage: 'Draft', items: [] };
    case 'requisitions':
      return { id: newId, productName: 'Sarf Malzeme İhtiyacı', productCode: 'SRF-01', quantity: 50, urgency: 'Normal', requestor: 'Üretim Şefliği', date: today, status: 'Beklemede' };
    case 'cariMovements':
      return { id: newId, cariId: 'default-cari', date: today, dueDate: today, type: 'ALIŞ FATURASI', amount: 5000, currency: '₺', description: 'Mal kabul faturası', documentNo: `FAT${year}0001`, direction: 'A' };
    case 'mutabakatRecords':
      return { id: newId, cariId: 'default-cari', period, ourBalance: 12500, supplierBalance: 12500, status: 'MUTABIK', notes: 'E-mutabakat onaylandı', updateDate: today };
  }
}
