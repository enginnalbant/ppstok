import { getElapsedDays } from '../../../core/domain/order-summary.utils';
import type { JobShipment, StokHareketi, StokKarti } from '../../../models';
import type { DiscrepancyReport } from './ledger-engine.utils';
import type { PartStockSummary } from './stock-engine.utils';

export type ProductsReminderFilter = 'all' | 'critical' | 'out' | 'movement';
export type MovementsReminderFilter = 'all' | 'discrepancy' | 'shipment' | 'receipt';
export type DatePreset = 'all' | 'today' | '7d' | '30d';

export interface ReminderCard {
  id: string;
  kind: 'critical' | 'out' | 'movement' | 'discrepancy' | 'shipment' | 'receipt';
  title: string;
  subtitle: string;
  badgeLabel: string;
  badgeTone: 'rose' | 'amber' | 'emerald' | 'sky';
  actionLabel: string;
  partId?: string;
  productCode?: string;
  receiptNo?: string;
}

export function buildProductsReminders(
  summaries: PartStockSummary[],
  parts: StokKarti[],
  movements: StokHareketi[]
): ReminderCard[] {
  const unitMap = new Map(parts.map(p => [p.id, p.unit]));
  const items: ReminderCard[] = [];

  for (const s of summaries.filter(x => x.health === 'out' || x.health === 'critical').slice(0, 6)) {
    const unit = unitMap.get(s.partId) || 'Adet';
    const isOut = s.health === 'out';
    items.push({
      id: `prod_${s.partId}`,
      kind: isOut ? 'out' : 'critical',
      title: `${s.productCode} · ${s.productName}`,
      subtitle: `Mevcut: ${s.available} ${unit} · Emniyet: ${s.safetyStock} ${unit}`,
      badgeLabel: isOut ? 'Tükendi' : 'Kritik',
      badgeTone: isOut ? 'rose' : 'amber',
      actionLabel: isOut ? '+ Sipariş Planla' : '+ Hızlı Fiş',
      partId: s.partId,
      productCode: s.productCode
    });
  }

  for (const m of movements.slice(0, 4)) {
    items.push({
      id: `mv_${m.id}`,
      kind: 'movement',
      title: `${m.fisNo} · ${m.productName}`,
      subtitle: `${m.type} · ${m.quantity} ${m.unit || 'Adet'} (${m.date})`,
      badgeLabel: m.type,
      badgeTone: m.type === 'Giriş' ? 'emerald' : 'sky',
      actionLabel: 'Detay Gör',
      productCode: m.productCode,
      receiptNo: m.fisNo
    });
  }
  return items;
}

export function buildMovementsReminders(
  discrepancies: DiscrepancyReport[],
  shipments: JobShipment[],
  movements: StokHareketi[]
): ReminderCard[] {
  const items: ReminderCard[] = [];

  for (const d of discrepancies.slice(0, 4)) {
    items.push({
      id: `disc_${d.productCode}`,
      kind: 'discrepancy',
      title: `${d.productCode} · ${d.productName}`,
      subtitle: `${d.adjustmentCount} tekrarlayan düzeltme · Net fark: ${d.netAdjustmentDelta > 0 ? '+' : ''}${d.netAdjustmentDelta}`,
      badgeLabel: 'Sayım Farkı',
      badgeTone: 'amber',
      actionLabel: 'Sorgula',
      productCode: d.productCode
    });
  }

  for (const sh of shipments.filter(s => s.status !== 'Teslim Edildi' && s.status !== 'İptal Edildi' && getElapsedDays(s.createdAt || s.estimatedDeliveryDate) >= 7).slice(0, 4)) {
    const days = getElapsedDays(sh.createdAt || sh.estimatedDeliveryDate);
    items.push({
      id: `ship_${sh.id}`,
      kind: 'shipment',
      title: `${sh.trackingNo || sh.id} · ${sh.carrierName || sh.destination}`,
      subtitle: `${days} gündür bekliyor · ${sh.cargoDetails || sh.status}`,
      badgeLabel: days >= 14 ? 'Gecikme: Kritik' : 'Geciken Sevkiyat',
      badgeTone: days >= 14 ? 'rose' : 'amber',
      actionLabel: 'İncele'
    });
  }

  for (const m of movements.slice(0, 4)) {
    items.push({
      id: `rec_${m.id}`,
      kind: 'receipt',
      title: `${m.fisNo} · ${m.productCode}`,
      subtitle: `${m.productName} · ${m.quantity} ${m.unit || 'Adet'}`,
      badgeLabel: m.type,
      badgeTone: m.type === 'Giriş' ? 'emerald' : 'sky',
      actionLabel: 'Detay',
      productCode: m.productCode,
      receiptNo: m.fisNo
    });
  }
  return items;
}

export function computeDatePresetRange(preset: DatePreset, todayIso: string): { from: string; to: string } {
  if (preset === 'all') return { from: '', to: '' };
  if (preset === 'today') return { from: todayIso, to: todayIso };
  const baseMs = Date.parse(`${todayIso}T00:00:00Z`) || Date.now();
  const offsetDays = preset === '7d' ? 6 : 29;
  const from = new Date(baseMs - offsetDays * 86400000).toISOString().slice(0, 10);
  return { from, to: todayIso };
}

function csvCell(val: string | number | undefined): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function buildMovementsExportCsv(movements: StokHareketi[]): string {
  const header = ['Tarih', 'Fiş No', 'İşlem Türü', 'Stok Kodu', 'Ürün Tanımı', 'Miktar', 'Birim', 'Önceki', 'Sonraki', 'Lokasyon', 'Personel', 'Notlar'];
  const rows = movements.map(m => [
    csvCell(m.date),
    csvCell(m.fisNo),
    csvCell(m.type),
    csvCell(m.productCode),
    csvCell(m.productName),
    csvCell(m.quantity),
    csvCell(m.unit || 'Adet'),
    csvCell(m.previousQty ?? ''),
    csvCell(m.resultingQty ?? ''),
    csvCell(m.location),
    csvCell(m.personel),
    csvCell(m.notes || '')
  ].join(';'));
  return `\uFEFF${[header.map(csvCell).join(';'), ...rows].join('\n')}`;
}
