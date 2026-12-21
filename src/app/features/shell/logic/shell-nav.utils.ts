import type { AppTab } from '../../../core/state/app-ui.service';
import type { Cari, CariMovement, InventorySubView, PlanningReminder, Requisition, Siparis, StokKarti } from '../../../models';
import {
  SHELL_COMMAND_CATALOG,
  SHELL_QUICK_NAV_ITEMS,
  SHELL_TAB_META_MAP,
  type ShellCommandItem,
  type ShellPageMeta,
  type ShellQuickNavId,
  type ShellQuickNavItem
} from './shell-catalog.utils';

export { SHELL_COMMAND_CATALOG, SHELL_QUICK_NAV_ITEMS, SHELL_TAB_META_MAP };
export type { ShellCommandItem, ShellPageMeta, ShellQuickNavId, ShellQuickNavItem };

export interface ShellAlertEntry {
  id: string;
  title: string;
  detail: string;
  tone: 'rose' | 'amber';
  targetTab: AppTab;
}

export interface ShellAlertSummary {
  criticalAlerts: number;
  activeReminders: number;
  alerts: ShellAlertEntry[];
}

export interface LiveClockParts {
  hm: string;
  sec: string;
  dateLabel: string;
}

const ISLERIM_SUB_META: Record<string, ShellPageMeta> = {
  dashboard: { title: 'İşlerim Dashboard', subtitle: 'Görevler, takvim ve kişisel operasyon özeti' },
  planlama: { title: 'Notlar & Hatırlatıcılar', subtitle: 'Kişisel not defteri, görevler ve hatırlatıcılar' },
  sablonlar: { title: 'Yazışma Şablonları', subtitle: 'Hazır metin ve yazışma şablonları' },
  sevkiyatlar: { title: 'Sevkiyatlar', subtitle: 'Lojistik ve sevkiyat takip kayıtları' }
};

export function resolveShellPageMeta(tab: AppTab, islerimSubTab?: string): ShellPageMeta {
  if (tab === 'islerim' && islerimSubTab && ISLERIM_SUB_META[islerimSubTab]) return ISLERIM_SUB_META[islerimSubTab];
  return SHELL_TAB_META_MAP[tab] || SHELL_TAB_META_MAP.dashboard;
}

export function resolveActiveQuickNavId(tab: AppTab, invSubView: InventorySubView): ShellQuickNavId | null {
  if (tab === 'dashboard') return 'dashboard';
  if (tab === 'stok_analiz') return 'analysis';
  if (tab === 'stok_sihirbazi') return 'wizard';
  return tab === 'stoklar' ? invSubView : null;
}

export function formatLiveClockParts(date: Date): LiveClockParts {
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    hm: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    sec: `:${pad(date.getSeconds())}`,
    dateLabel: date.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', weekday: 'short' })
  };
}

export function computeShellAlertSummary(
  requisitions: Requisition[],
  reminders: PlanningReminder[],
  kritikStoklar: StokKarti[],
  cariMovements: CariMovement[],
  todayIso: string
): ShellAlertSummary {
  const alerts: ShellAlertEntry[] = [];
  if (kritikStoklar.length > 0) {
    alerts.push({
      id: 'kritik-stok', title: `${kritikStoklar.length} Kritik Stok Seviyesi`,
      detail: kritikStoklar.slice(0, 2).map(s => s.productCode).join(', '), tone: 'rose', targetTab: 'stoklar'
    });
  }
  const urgentReqs = requisitions.filter(r => r.status === 'Beklemede' && (r.urgency === 'Kritik' || r.urgency === 'Yüksek'));
  if (urgentReqs.length > 0) {
    alerts.push({
      id: 'acil-talepler', title: `${urgentReqs.length} Acil Satınalma Talebi`,
      detail: urgentReqs.slice(0, 2).map(r => r.productName).join(', '), tone: 'amber', targetTab: 'talep_listesi'
    });
  }
  const overdueMoves = cariMovements.filter(m => m.dueDate && m.dueDate < todayIso && m.direction === 'B');
  if (overdueMoves.length > 0) {
    alerts.push({
      id: 'vade-gecen', title: `${overdueMoves.length} Vadesi Geçen Cari Hareket`,
      detail: 'Cari bakiye & vade takibini kontrol edin', tone: 'rose', targetTab: 'cari_bakiye'
    });
  }
  return {
    criticalAlerts: kritikStoklar.length + urgentReqs.length + overdueMoves.length,
    activeReminders: reminders.filter(r => r.status === 'Active').length,
    alerts
  };
}

export function filterShellCommands(
  query: string,
  stocks: StokKarti[],
  cariler: Cari[],
  orders: Siparis[]
): ShellCommandItem[] {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  if (!q) return SHELL_COMMAND_CATALOG.slice(0, 8);
  const results: ShellCommandItem[] = SHELL_COMMAND_CATALOG.filter(
    i => i.label.toLocaleLowerCase('tr-TR').includes(q) || i.category.toLocaleLowerCase('tr-TR').includes(q) || i.keywords.toLocaleLowerCase('tr-TR').includes(q)
  );
  for (const st of stocks) {
    if (results.length >= 12) break;
    if (st.productCode?.toLocaleLowerCase('tr-TR').includes(q) || st.productName?.toLocaleLowerCase('tr-TR').includes(q)) {
      results.push({ id: `stock-${st.id}`, label: `${st.productCode} · ${st.productName}`, category: 'Stok Kartı', icon: 'inventory_2', tab: 'stoklar', invSubView: 'products', keywords: st.productCode || '' });
    }
  }
  for (const c of cariler) {
    if (results.length >= 12) break;
    if (c.name?.toLocaleLowerCase('tr-TR').includes(q)) {
      results.push({ id: `cari-${c.id}`, label: c.name, category: 'Cari', icon: 'business', tab: 'cariler', keywords: c.name });
    }
  }
  for (const o of orders) {
    if (results.length >= 12) break;
    if (o.orderNo?.toLocaleLowerCase('tr-TR').includes(q)) {
      results.push({ id: `order-${o.id}`, label: `Sipariş ${o.orderNo}`, category: 'Sipariş', icon: 'shopping_cart', tab: 'siparisler', keywords: o.orderNo });
    }
  }
  return results.slice(0, 12);
}
