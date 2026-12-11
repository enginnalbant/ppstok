import type { Cari, CariMovement } from '../../models/cari.models';
import type { StokKarti } from '../../models/inventory.models';
import type { Siparis } from '../../models/order.models';
import type { SubcontractingWork } from '../../models/subcontracting.models';

export interface DbAuditReport {
  severity: 'success' | 'warning' | 'error';
  message: string;
  detail: string;
  fixAction?: string;
}

export interface DbAuditSnapshot {
  cariler: Cari[];
  siparisler: Siparis[];
  stokKartlari: StokKarti[];
  subcontractingWorks: SubcontractingWork[];
  cariMovements: CariMovement[];
}

/**
 * Runs O(N + M) referential integrity and stock health checks using Set indexing.
 */
export function buildDbAuditReports(snapshot: DbAuditSnapshot): DbAuditReport[] {
  const reports: DbAuditReport[] = [];
  const cariIds = new Set(snapshot.cariler.map(c => c.id));
  const productCodes = new Set(snapshot.stokKartlari.map(s => s.productCode));

  for (const s of snapshot.siparisler) {
    if (!cariIds.has(s.cariId)) {
      reports.push({
        severity: 'error',
        message: 'Kayıp Cari Referansı (Sipariş)',
        detail: `Sipariş No: ${s.orderNo} için Cari ID: ${s.cariId} mevcut tedarikçiler arasında bulunamadı!`,
        fixAction: 'fix_cari_refs'
      });
    }
  }

  for (const f of snapshot.subcontractingWorks) {
    if (!productCodes.has(f.productCode)) {
      reports.push({
        severity: 'warning',
        message: 'Kayıp Ürün Kodu Referansı (Fason İş)',
        detail: `Fason İş No: ${f.fasonNo || 'Belirsiz'} için Ürün Kodu: ${f.productCode} seçili stok kartları arasında yok.`,
        fixAction: 'fix_product_code_refs'
      });
    }
  }

  for (const s of snapshot.stokKartlari) {
    if (s.initialQty < 0) {
      reports.push({
        severity: 'error',
        message: 'Negatif Stok Seviyesi',
        detail: `${s.productName} (${s.productCode}) stok miktarı negatif değerde (${s.initialQty})!`,
        fixAction: 'fix_negative_stocks'
      });
    }
    if (s.initialQty < s.safetyStock) {
      reports.push({
        severity: 'warning',
        message: 'Kritik Emniyet Stoğu Aşımı',
        detail: `${s.productName} için stok seviyesi (${s.initialQty}), emniyet miktarının (${s.safetyStock}) altına düştü.`,
        fixAction: 'create_requisition'
      });
    }
  }

  for (const m of snapshot.cariMovements) {
    if (!cariIds.has(m.cariId)) {
      reports.push({
        severity: 'error',
        message: 'Kayıp Cari Referansı (Cari Hareket)',
        detail: `Fatura No: ${m.documentNo} için Cari ID: ${m.cariId} bulunamadı!`,
        fixAction: 'fix_cari_refs'
      });
    }
  }

  if (reports.length === 0) {
    reports.push({
      severity: 'success',
      message: 'Mükemmel Veri Bütünlüğü',
      detail: 'Hatalı veya kayıp referans bulunamadı! Veritabanı sistemi %100 sağlıklı.'
    });
  }

  return reports;
}
