import type { StockLocation, StockReceipt } from '../../../models';
import type { PartStockSummary } from './stock-engine.utils';
import type { LocationTreeNode, WarehouseUtilizationSummary } from './warehouse-engine.utils';

export type ReceiptAlertFilter = 'all' | 'reversed' | 'multi' | 'recent';
export type StockQuickFilter = 'all' | 'critical' | 'reserved' | 'incoming';

export interface OpsAlertCard {
  id: string;
  kind: string;
  title: string;
  subtitle: string;
  badgeLabel: string;
  badgeTone: 'rose' | 'amber' | 'emerald' | 'sky';
  actionLabel: string;
  targetId: string;
}

export interface ReceiptsKpiSummary {
  totalReceipts: number;
  totalItems: number;
  inboundQty: number;
  outboundQty: number;
  reversedCount: number;
  qtySeries: number[];
  inSeries: number[];
  outSeries: number[];
  itemSeries: number[];
}

export function buildReceiptsSummary(receipts: StockReceipt[]): ReceiptsKpiSummary {
  let totalItems = 0, inboundQty = 0, outboundQty = 0, reversedCount = 0;
  for (const r of receipts) {
    totalItems += r.itemCount;
    if (r.status === 'REVERSED') reversedCount++;
    if (r.movementType === 'Giriş' || r.movementType === 'İade') inboundQty += r.totalQuantity;
    else outboundQty += r.totalQuantity;
  }
  const recent = [...receipts].slice(0, 8).reverse();
  const isIn = (r: StockReceipt) => r.movementType === 'Giriş' || r.movementType === 'İade';
  return {
    totalReceipts: receipts.length, totalItems, inboundQty, outboundQty, reversedCount,
    qtySeries: recent.map(r => r.totalQuantity),
    inSeries: recent.map(r => (isIn(r) ? r.totalQuantity : 0)),
    outSeries: recent.map(r => (isIn(r) ? 0 : r.totalQuantity)),
    itemSeries: recent.map(r => r.itemCount)
  };
}

export function buildReceiptsReminders(receipts: StockReceipt[]): OpsAlertCard[] {
  const cards: OpsAlertCard[] = [];
  for (const r of receipts.filter(x => x.status === 'REVERSED').slice(0, 3)) {
    cards.push({ id: `rev_${r.id}`, kind: 'reversed', title: `${r.receiptNumber} · ${r.movementType}`, subtitle: `${r.itemCount} kalem · ${r.totalQuantity} birim (${r.displayDateTime})`, badgeLabel: 'İptal / Ters Fiş', badgeTone: 'rose', actionLabel: 'Fişi İncele', targetId: r.id });
  }
  for (const r of receipts.filter(x => x.status !== 'REVERSED' && x.itemCount >= 2).slice(0, 3)) {
    cards.push({ id: `multi_${r.id}`, kind: 'multi', title: `${r.receiptNumber} · ${r.itemCount} Kalem`, subtitle: `${r.description || r.movementType} · Toplam ${r.totalQuantity} birim`, badgeLabel: 'Çoklu Kalem', badgeTone: 'amber', actionLabel: 'Fişi Aç', targetId: r.id });
  }
  for (const r of receipts.filter(x => x.status !== 'REVERSED').slice(0, 3)) {
    cards.push({ id: `rec_${r.id}`, kind: 'recent', title: `${r.receiptNumber} · ${r.movementType}`, subtitle: `${r.displayDateTime} · ${r.totalQuantity} birim`, badgeLabel: r.movementType === 'Giriş' ? 'Mal Kabul' : r.movementType, badgeTone: r.movementType === 'Giriş' ? 'emerald' : 'sky', actionLabel: 'Detay', targetId: r.id });
  }
  return cards;
}

function csvCell(val: string | number | undefined): string {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

export function buildReceiptsExportCsv(receipts: StockReceipt[]): string {
  const header = ['Fiş No', 'Tarih / Saat', 'İşlem Türü', 'Kalem Sayısı', 'Toplam Miktar', 'Durum', 'Açıklama'];
  const rows = receipts.map(r => [
    csvCell(r.receiptNumber), csvCell(r.displayDateTime), csvCell(r.movementType),
    csvCell(r.itemCount), csvCell(r.totalQuantity),
    csvCell(r.status === 'REVERSED' ? 'İptal' : 'Tamamlandı'), csvCell(r.description || '')
  ].join(';'));
  return `\uFEFF${[header.map(csvCell).join(';'), ...rows].join('\n')}`;
}

export interface StockQuickSummary {
  totalSkus: number; totalOnHand: number; totalReserved: number;
  totalAvailable: number; totalIncoming: number; criticalCount: number;
}

export function buildStockQuickSummary(summaries: PartStockSummary[]): StockQuickSummary {
  return summaries.reduce<StockQuickSummary>((acc, s) => {
    acc.totalSkus++; acc.totalOnHand += s.onHand; acc.totalReserved += s.reserved;
    acc.totalAvailable += s.available; acc.totalIncoming += s.incoming;
    if (s.health === 'out' || s.health === 'critical') acc.criticalCount++;
    return acc;
  }, { totalSkus: 0, totalOnHand: 0, totalReserved: 0, totalAvailable: 0, totalIncoming: 0, criticalCount: 0 });
}

export function filterStockSummaries(summaries: PartStockSummary[], query: string, tab: StockQuickFilter): PartStockSummary[] {
  const q = query.trim().toLowerCase();
  return summaries.filter(s => {
    if (tab === 'critical' && s.health !== 'out' && s.health !== 'critical') return false;
    if (tab === 'reserved' && s.reserved <= 0) return false;
    if (tab === 'incoming' && s.incoming <= 0) return false;
    return !q || s.productCode.toLowerCase().includes(q) || s.productName.toLowerCase().includes(q);
  });
}

export interface WarehouseOverviewMetrics {
  warehouseCount: number; locationCount: number; avgUtilizationPct: number;
  totalQty: number; totalValue: number; warningCount: number;
}

export function buildWarehouseOverviewMetrics(utils: WarehouseUtilizationSummary[]): WarehouseOverviewMetrics {
  const warehouseCount = utils.length;
  const locationCount = utils.reduce((s, u) => s + u.locationCount, 0);
  const totalQty = utils.reduce((s, u) => s + u.totalQty, 0);
  const totalValue = utils.reduce((s, u) => s + u.totalValue, 0);
  const warningCount = utils.filter(u => u.status !== 'normal').length;
  const avgUtilizationPct = warehouseCount > 0 ? Math.round(utils.reduce((s, u) => s + u.utilizationPct, 0) / warehouseCount) : 0;
  return { warehouseCount, locationCount, avgUtilizationPct, totalQty, totalValue, warningCount };
}

export function buildWarehouseAlerts(utils: WarehouseUtilizationSummary[]): OpsAlertCard[] {
  const cards: OpsAlertCard[] = [];
  for (const u of utils.filter(x => x.status !== 'normal')) {
    cards.push({ id: `wh_cap_${u.warehouse.id}`, kind: 'capacity', title: `${u.warehouse.name} (${u.warehouse.code})`, subtitle: `${u.totalQty} / ${u.warehouse.totalCapacity} birim · ${u.locationCount} konum`, badgeLabel: u.status === 'critical' ? `Kritik %${u.utilizationPct}` : `Yüksek %${u.utilizationPct}`, badgeTone: u.status === 'critical' ? 'rose' : 'amber', actionLabel: 'Depoyu Filtrele', targetId: u.warehouse.id });
  }
  for (const u of utils.filter(x => x.locationCount === 0 || x.totalQty === 0).slice(0, 3)) {
    cards.push({ id: `wh_idle_${u.warehouse.id}`, kind: 'idle', title: `${u.warehouse.name} (${u.warehouse.code})`, subtitle: u.locationCount === 0 ? 'Henüz raf veya konum tanımlanmamış' : `${u.locationCount} konum tanımlı, mevcut stok 0`, badgeLabel: u.locationCount === 0 ? 'Konum Eksik' : 'Boş Depo', badgeTone: 'sky', actionLabel: 'Seç', targetId: u.warehouse.id });
  }
  return cards;
}

export function getLocationTypeLabel(type: StockLocation['locationType']): string {
  const map: Record<StockLocation['locationType'], string> = {
    zone: 'Bölge', aisle: 'Koridor', rack: 'Raf Bloğu', shelf: 'Raf', bin: 'Göz', staging: 'Kabul / Sevk'
  };
  return map[type] || type;
}

export function filterWarehouseTreeNodes(nodes: LocationTreeNode[], query: string, typeFilter: string): LocationTreeNode[] {
  const q = query.trim().toLowerCase();
  return nodes.filter(n => {
    if (typeFilter !== 'all' && n.location.locationType !== typeFilter) return false;
    if (!q) return true;
    const hay = `${n.location.name} ${n.location.code} ${n.location.pathString} ${n.location.barcode || ''}`.toLowerCase();
    return hay.includes(q);
  });
}
