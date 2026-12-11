import { getOrderTotalWithVat } from '../../../core/domain/order-summary.utils';
import type { EnrichedStock } from '../../../core/domain/stock-enrichment.utils';
import type { JobShipment, Requisition, Siparis, StokHareketi } from '../../../models';
import type { OverdueSubcontractingItem } from './dashboard-metrics.utils';
import type { DashboardShortcutItem, ShortcutGroupId } from './dashboard-shortcut-catalog';

export type ReminderFilter = 'all' | 'critical' | 'shipment' | 'fason';
export type LiveFeedFilter = 'all' | 'siparis' | 'kritik' | 'hareket' | 'talep';

export interface DashboardReminderCard {
  id: string;
  kind: 'shipment' | 'fason';
  title: string;
  subtitle: string;
  diffDays: number;
  severityLabel: string;
  isCritical: boolean;
  sourceShipment?: JobShipment;
  sourceFason?: OverdueSubcontractingItem['work'];
}

export interface LiveOperationItem {
  id: string;
  kind: Exclude<LiveFeedFilter, 'all'>;
  title: string;
  subtitle: string;
  statusLabel: string;
  statusClass: string;
  icon: string;
  iconBgClass: string;
  sortKey: string;
}

export function filterDashboardShortcuts(
  items: DashboardShortcutItem[],
  group: ShortcutGroupId,
  query: string
): DashboardShortcutItem[] {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  return items.filter(item => {
    if (group !== 'all' && item.group !== group) return false;
    return !q || `${item.title} ${item.subtitle} ${item.tag}`.toLocaleLowerCase('tr-TR').includes(q);
  });
}

export function buildDashboardReminders(
  shipments: { shipment: JobShipment; diffDays: number }[],
  fasonWorks: OverdueSubcontractingItem[],
  filter: ReminderFilter
): DashboardReminderCard[] {
  const mappedShip: DashboardReminderCard[] = shipments.map(item => ({
    id: `ship-${item.shipment.id}`,
    kind: 'shipment',
    title: `${item.shipment.trackingNo || 'Sevkiyat'} · ${item.diffDays}g yolda`,
    subtitle: item.shipment.carrierName || 'Taşıyıcı belirtilmedi',
    diffDays: item.diffDays,
    severityLabel: item.diffDays >= 14 ? 'Gecikme: Kritik' : 'Gecikme',
    isCritical: item.diffDays >= 14,
    sourceShipment: item.shipment
  }));
  const mappedFason: DashboardReminderCard[] = fasonWorks.map(item => ({
    id: `fason-${item.work.id}`,
    kind: 'fason',
    title: `${item.work.productName} · ${item.diffDays}g geçti`,
    subtitle: 'Fason atölye takibi',
    diffDays: item.diffDays,
    severityLabel: item.diffDays >= 14 ? 'Gecikme: Kritik' : 'Atölye Riski',
    isCritical: item.diffDays >= 14,
    sourceFason: item.work
  }));
  return [...mappedShip, ...mappedFason]
    .filter(r => (filter === 'critical' ? r.isCritical : filter === 'all' || r.kind === filter))
    .sort((a, b) => b.diffDays - a.diffDays);
}

export function buildLiveOperationsFeed(
  pendingOrders: Siparis[],
  criticalStocks: EnrichedStock[],
  movements: StokHareketi[],
  requisitions: Requisition[],
  getCariName: (id: string) => string,
  filter: LiveFeedFilter,
  query: string
): LiveOperationItem[] {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  const rows: LiveOperationItem[] = [
    ...pendingOrders.slice(0, 6).map(sip => ({
      id: `ord-${sip.id}`,
      kind: 'siparis' as const,
      title: `${sip.orderNo} · ${Math.round(getOrderTotalWithVat(sip)).toLocaleString('tr-TR')} ${sip.currency}`,
      subtitle: getCariName(sip.cariId),
      statusLabel: 'Yolda',
      statusClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: 'local_shipping',
      iconBgClass: 'bg-slate-100 text-slate-600',
      sortKey: sip.date || ''
    })),
    ...criticalStocks.slice(0, 6).map(st => ({
      id: `stk-${st.id}`,
      kind: 'kritik' as const,
      title: `${st.productName} · ${st.currentStock} ${st.unit}`,
      subtitle: `${st.productCode} · Sınır: ${st.safetyStock}`,
      statusLabel: 'Emniyet Altı',
      statusClass: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: 'warning_amber',
      iconBgClass: 'bg-rose-50 text-rose-600',
      sortKey: st.productCode
    })),
    ...movements.slice(0, 6).map(m => ({
      id: `mov-${m.id}`,
      kind: 'hareket' as const,
      title: `${m.productName} · ${m.type === 'Giriş' ? '+' : '-'}${m.quantity} ${m.type}`,
      subtitle: `${m.date} · ${m.personel || 'Sistem'}`,
      statusLabel: m.type === 'Giriş' ? 'Tamamlandı' : m.type,
      statusClass: m.type === 'Giriş' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200',
      icon: 'swap_horiz',
      iconBgClass: 'bg-sky-50 text-sky-600',
      sortKey: m.date || ''
    })),
    ...requisitions.slice(0, 4).map(r => ({
      id: `req-${r.id}`,
      kind: 'talep' as const,
      title: `${r.productName} · ${r.quantity} Adet`,
      subtitle: `${r.requestor} birimi`,
      statusLabel: r.urgency === 'Kritik' ? 'Kritik Talep' : 'Beklemede',
      statusClass: r.urgency === 'Kritik' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-700 border-amber-200',
      icon: 'shopping_basket',
      iconBgClass: 'bg-amber-50 text-amber-600',
      sortKey: r.date || ''
    }))
  ];
  return rows.filter(r => {
    if (filter !== 'all' && r.kind !== filter) return false;
    return !q || `${r.title} ${r.subtitle} ${r.statusLabel}`.toLocaleLowerCase('tr-TR').includes(q);
  });
}
