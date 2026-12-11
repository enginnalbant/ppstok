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

export { SHELL_COMMAND_CATALOG, SHELL_QUICK_NAV_ITEMS };
export type { ShellCommandItem, ShellPageMeta, ShellQuickNavId, ShellQuickNavItem };

export interface ShellAlertEntry {
  id: string;
  title: string;
  detail: string;
  tone: 'rose' | 'amber';
  targetTab: AppTab;
}

export interface ShellAlertSummary {
  pendingRequisitions: number;
  activeReminders: number;
  criticalAlerts: number;
  alerts: ShellAlertEntry[];
}

export function resolveShellPageMeta(activeTab: AppTab, islerimSubTab?: string): ShellPageMeta {
  if (activeTab === 'islerim') {
    if (islerimSubTab === 'planlama') return { title: 'Notlar & Hatırlatıcılar', subtitle: 'Not defterleri ve zamanlanmış hatırlatıcılar' };
    if (islerimSubTab === 'sablonlar') return { title: 'Yazışma Şablonları', subtitle: 'Kurumsal e-posta ve teklif şablonları' };
    if (islerimSubTab === 'sevkiyatlar') return { title: 'Sevkiyatlar', subtitle: 'Gelen ve giden nakliye takip paneli' };
  }
  return SHELL_TAB_META_MAP[activeTab] || SHELL_TAB_META_MAP.dashboard;
}

export function resolveActiveQuickNavId(activeTab: AppTab, invSubView: InventorySubView): ShellQuickNavId | null {
  if (activeTab === 'dashboard') return 'dashboard';
  if (activeTab === 'stok_analiz') return 'analysis';
  if (activeTab === 'stok_sihirbazi') return 'wizard';
  if (activeTab === 'stoklar') {
    if (invSubView === 'products' || invSubView === 'movements') return 'products';
    if (invSubView === 'receipts') return 'receipts';
    if (invSubView === 'settings' || invSubView === 'warehouses') return 'settings';
    return 'overview';
  }
  return null;
}

export function filterShellCommands(
  query: string,
  stocks: readonly StokKarti[] = [],
  cariler: readonly Cari[] = [],
  orders: readonly Siparis[] = []
): ShellCommandItem[] {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  if (!q) return SHELL_COMMAND_CATALOG.slice(0, 7);

  const navMatches = SHELL_COMMAND_CATALOG.filter(item =>
    `${item.label} ${item.category} ${item.keywords}`.toLocaleLowerCase('tr-TR').includes(q)
  );
  const stockMatches: ShellCommandItem[] = stocks
    .filter(s => `${s.productCode} ${s.productName}`.toLocaleLowerCase('tr-TR').includes(q))
    .slice(0, 3)
    .map(s => ({
      id: `st-${s.id}`, label: `${s.productCode} · ${s.productName}`, category: 'Stok Kartı',
      icon: 'inventory_2', tab: 'stoklar', invSubView: 'products', keywords: s.productCode
    }));
  const cariMatches: ShellCommandItem[] = cariler
    .filter(c => `${c.name} ${c.taxNo || ''}`.toLocaleLowerCase('tr-TR').includes(q))
    .slice(0, 3)
    .map(c => ({
      id: `cr-${c.id}`, label: c.name, category: 'Cari Hesap',
      icon: 'business', tab: 'cariler', keywords: c.name
    }));
  const orderMatches: ShellCommandItem[] = orders
    .filter(o => !o.cancelled && `${o.orderNo || ''} ${o.id}`.toLocaleLowerCase('tr-TR').includes(q))
    .slice(0, 2)
    .map(o => ({
      id: `or-${o.id}`, label: `Sipariş ${o.orderNo || o.id}`, category: 'Sipariş',
      icon: 'shopping_cart', tab: 'siparisler', keywords: o.orderNo || o.id
    }));
  return [...navMatches, ...stockMatches, ...cariMatches, ...orderMatches].slice(0, 8);
}

export function formatLiveClockParts(now: Date): { hm: string; sec: string; dateLabel: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const months = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const days = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  return {
    hm: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    sec: `:${pad(now.getSeconds())}`,
    dateLabel: `${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}, ${days[now.getDay()]}`
  };
}

export function computeShellAlertSummary(
  requisitions: readonly Requisition[],
  reminders: readonly PlanningReminder[],
  kritikStoklar: readonly StokKarti[],
  cariMovements: readonly CariMovement[],
  todayIso: string
): ShellAlertSummary {
  const pendingRequisitions = requisitions.filter(r => r.status === 'Beklemede').length;
  const activeReminders = reminders.filter(r => r.status === 'Active').length;
  const overdueMoves = cariMovements.filter(m => m.direction === 'A' && m.dueDate && m.dueDate < todayIso);
  const alerts: ShellAlertEntry[] = [];

  for (const m of overdueMoves.slice(0, 3)) {
    alerts.push({
      id: `due-${m.id}`,
      title: `Vadesi Geçen Fatura (${m.documentNo || 'Belge'})`,
      detail: `Vade: ${m.dueDate} · ₺${Math.round(m.amount || 0).toLocaleString('tr-TR')}`,
      tone: 'rose',
      targetTab: 'cari_bakiye'
    });
  }
  for (const st of kritikStoklar.slice(0, 3)) {
    alerts.push({
      id: `stk-${st.id}`,
      title: `Kritik Stok: ${st.productName}`,
      detail: `Kod: ${st.productCode} · Bakiye: ${st.initialQty ?? 0} ${st.unit || 'Adet'}`,
      tone: 'amber',
      targetTab: 'stoklar'
    });
  }

  return { pendingRequisitions, activeReminders, criticalAlerts: overdueMoves.length + kritikStoklar.length, alerts };
}
