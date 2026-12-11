import type {
  AnalyticsDashboardSummary,
  ReportTemplateId,
  StockCoverageForecastRow,
  StructuredReportDataset
} from '../../../models';
import type { LiveBusinessSnapshot } from './ai-intent-router.utils';

const fmtNum = (n: number): string => Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 1 });

const orderIsDelayed = (date: string, vadeDays: number | null, status: string | undefined, today: string): boolean => {
  if (status === 'Gecikmiş') return true;
  if (!date || vadeDays == null) return false;
  const due = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(due.getTime())) return false;
  due.setUTCDate(due.getUTCDate() + Number(vadeDays));
  return due.toISOString().slice(0, 10) < today;
};

export function computeAnalyticsDashboard(snap: LiveBusinessSnapshot): AnalyticsDashboardSummary {
  const today = new Date().toISOString().slice(0, 10);
  const incomingByCode = new Map<string, number>();
  const supplierSpend = new Map<string, number>();
  const cariMap = new Map(snap.cariler.map(c => [c.id, c.name]));
  let delayedOrderCount = 0;
  let totalOrderAmountTry = 0;
  let openOrderCount = 0;

  for (const ord of snap.orders) {
    if (ord.cancelled) continue;
    const isOpen = !ord.isClosed && ord.siparisDurumu !== 'Teslim Edildi';
    if (isOpen) {
      openOrderCount++;
      if (orderIsDelayed(ord.date, ord.vadeDays, ord.siparisDurumu, today)) delayedOrderCount++;
    }
    const orderTotal = (ord.items || []).reduce((s, it) => s + Number(it.quantity || 0) * Number(it.price || 0), 0);
    totalOrderAmountTry += orderTotal;
    const sName = cariMap.get(ord.cariId) || 'Genel Tedarikçi';
    supplierSpend.set(sName, (supplierSpend.get(sName) || 0) + orderTotal);
    if (isOpen) {
      for (const it of ord.items || []) {
        const key = (it.productCode || it.productName || '').toUpperCase();
        const rec = (it.deliveries || []).reduce((s, d) => s + Number(d.quantity || 0), 0);
        if (key) incomingByCode.set(key, (incomingByCode.get(key) || 0) + Math.max(0, Number(it.quantity || 0) - rec));
      }
    }
  }

  let totalQty = 0;
  let criticalCount = 0;
  let totalNetShortage = 0;
  const stockForecasts: StockCoverageForecastRow[] = snap.stocks.map(st => {
    const qty = Number(st.initialQty || 0);
    const safety = Number(st.safetyStock || 0);
    const incoming = incomingByCode.get((st.productCode || '').toUpperCase()) || 0;
    totalQty += qty;
    const dailyUse = Math.max(0.5, Number((safety > 0 ? safety / 14 : Math.max(1, qty / 30)).toFixed(2)));
    const coverageDays = Number((qty / dailyUse).toFixed(1));
    const reorderPoint = Math.ceil(safety + dailyUse * 5);
    const shortage = Math.max(0, safety - (qty + incoming));
    if (safety > 0 && qty <= safety) criticalCount++;
    totalNetShortage += shortage;
    const riskLevel = qty <= safety && safety > 0 ? 'KRİTİK' : coverageDays < 10 ? 'DÜŞÜK' : 'NORMAL';
    return {
      productCode: st.productCode || st.id.slice(0, 8), productName: st.productName, availableQty: qty,
      safetyStock: safety, avgDailyConsumption: dailyUse, coverageDays, reorderPoint,
      recommendedOrderQty: Math.max(shortage, qty < reorderPoint ? reorderPoint - qty : 0), riskLevel
    };
  });

  stockForecasts.sort((a, b) => b.recommendedOrderQty - a.recommendedOrderQty || a.coverageDays - b.coverageDays);
  const avgCoverageDays = stockForecasts.length > 0 ? Number((stockForecasts.reduce((s, r) => s + r.coverageDays, 0) / stockForecasts.length).toFixed(1)) : 0;

  let totalDebtTry = 0;
  let totalCreditTry = 0;
  for (const mv of snap.cariMovements) {
    const amt = Number(mv.amount || 0);
    if (mv.direction === 'B') totalDebtTry += amt;
    else totalCreditTry += amt;
  }

  const activeFason = snap.fasonIsler.filter(f => f.status === 'GÖNDERİLDİ' || f.status === 'İŞLEMEDE');
  const delayedFason = activeFason.filter(f => Boolean(f.expectedDate && f.expectedDate < today));
  const remainingFasonQty = activeFason.reduce((s, f) => s + Math.max(0, Number(f.quantity || 0) - Number(f.receivedQty || 0)), 0);

  return {
    generatedAt: new Date().toISOString(),
    stock: { skuCount: snap.stocks.length, totalQty, criticalCount, totalNetShortage, avgCoverageDays },
    procurement: {
      openOrderCount,
      delayedOrderCount,
      totalOrderAmountTry,
      topSuppliers: [...supplierSpend.entries()].map(([name, totalTry]) => ({ name, totalTry })).sort((a, b) => b.totalTry - a.totalTry).slice(0, 6)
    },
    cari: { accountCount: snap.cariler.length, totalDebtTry, totalCreditTry, netBalanceTry: totalCreditTry - totalDebtTry },
    fason: { activeCount: activeFason.length, delayedCount: delayedFason.length, remainingAtSubcontractorQty: remainingFasonQty },
    stockForecasts: stockForecasts.slice(0, 20)
  };
}

export function buildStructuredReport(templateId: ReportTemplateId, snap: LiveBusinessSnapshot, dash: AnalyticsDashboardSummary): StructuredReportDataset {
  const now = new Date().toISOString();
  if (templateId === 'critical_stock_forecast') {
    return {
      templateId, title: 'Kritik Stok & Tüketim Tahmin Raporu', subtitle: 'Stock Coverage Days & Reorder Point Analizi', generatedAt: now,
      kpis: [
        { label: 'Kritik SKU', value: fmtNum(dash.stock.criticalCount) },
        { label: 'Net Eksik', value: fmtNum(dash.stock.totalNetShortage) },
        { label: 'Ort. Kapsam', value: `${fmtNum(dash.stock.avgCoverageDays)} gün` }
      ],
      columns: ['Stok Kodu', 'Ürün Adı', 'Mevcut', 'Emniyet', 'Günlük Tüketim', 'Kapsam (Gün)', 'Önerilen Sipariş', 'Risk'],
      rows: dash.stockForecasts.map(r => [r.productCode, r.productName, r.availableQty, r.safetyStock, r.avgDailyConsumption, r.coverageDays, r.recommendedOrderQty, r.riskLevel]),
      citations: ['Firestore: stoklar', 'Firestore: siparisler']
    };
  }
  if (templateId === 'supplier_spend_cari') {
    return {
      templateId, title: 'Tedarikçi Harcama & Cari Bakiye Raporu', subtitle: 'Satınalma Hacmi ve Borç/Alacak Özeti', generatedAt: now,
      kpis: [
        { label: 'Sipariş Hacmi', value: `${fmtNum(dash.procurement.totalOrderAmountTry)} ₺` },
        { label: 'Toplam Borç', value: `${fmtNum(dash.cari.totalDebtTry)} ₺` },
        { label: 'Toplam Alacak', value: `${fmtNum(dash.cari.totalCreditTry)} ₺` }
      ],
      columns: ['Tedarikçi / Cari', 'Toplam Sipariş Tutarı (₺)', 'Durum'],
      rows: dash.procurement.topSuppliers.map(s => [s.name, Math.round(s.totalTry), dash.procurement.delayedOrderCount > 0 ? 'Gecikme Kontrolü' : 'Aktif']),
      citations: ['Firestore: siparisler', 'Firestore: cariler', 'Firestore: cariMovements']
    };
  }
  if (templateId === 'fason_operations') {
    return {
      templateId, title: 'Fason Operasyon & Teslimat Raporu', subtitle: 'Fasoncudaki Malzeme ve Gecikme Analizi', generatedAt: now,
      kpis: [
        { label: 'Aktif Fason', value: fmtNum(dash.fason.activeCount) },
        { label: 'Bekleyen Adet', value: fmtNum(dash.fason.remainingAtSubcontractorQty) },
        { label: 'Geciken İş', value: fmtNum(dash.fason.delayedCount) }
      ],
      columns: ['Fason No', 'Fasoncu', 'Ürün', 'Gönderilen', 'Kalan', 'Durum'],
      rows: snap.fasonIsler.slice(0, 25).map(f => [f.fasonNo || f.id.slice(0, 8), f.subcontractorName || '-', f.productName, f.quantity, Math.max(0, Number(f.quantity || 0) - Number(f.receivedQty || 0)), f.status]),
      citations: ['Firestore: fasonIsler']
    };
  }
  return {
    templateId: 'executive_summary', title: 'Yönetici Operasyonel İş Zekası Özeti', subtitle: 'Stok, Satınalma, Cari ve Fason Birleşik KPI Raporu', generatedAt: now,
    kpis: [
      { label: 'Toplam Stok', value: fmtNum(dash.stock.totalQty) },
      { label: 'Açık Sipariş', value: fmtNum(dash.procurement.openOrderCount) },
      { label: 'Net Cari', value: `${fmtNum(dash.cari.netBalanceTry)} ₺` },
      { label: 'Aktif Fason', value: fmtNum(dash.fason.activeCount) }
    ],
    columns: ['Modül', 'Gösterge', 'Değer', 'Risk / Not'],
    rows: [
      ['Stok', 'Kritik Emniyet Altı Ürün', fmtNum(dash.stock.criticalCount), `${fmtNum(dash.stock.totalNetShortage)} birim net eksik`],
      ['Satınalma', 'Açık / Geciken Sipariş', `${dash.procurement.openOrderCount} / ${dash.procurement.delayedOrderCount}`, `${fmtNum(dash.procurement.totalOrderAmountTry)} ₺ toplam hacim`],
      ['Cari', 'Borç / Alacak Dengesi', `${fmtNum(dash.cari.netBalanceTry)} ₺`, `${dash.cari.accountCount} aktif cari kart`],
      ['Fason', 'Fasoncudaki Bakiye', fmtNum(dash.fason.remainingAtSubcontractorQty), `${dash.fason.delayedCount} geciken iş`]
    ],
    citations: ['Firestore: stoklar', 'Firestore: siparisler', 'Firestore: cariler', 'Firestore: fasonIsler']
  };
}
