import type { Cari } from '../../../models';
import type { CariActivityItem } from './cari-activities.utils';
import type { CariStatement } from './cari-statements.utils';

export type CariRiskFilter = 'all' | 'risky' | 'watch' | 'safe';
export type CarilerQuickFilter = 'all' | 'withBalance' | 'overdue' | 'missingInfo';

export interface CariAlertCard {
  id: string;
  kind: 'overdue' | 'risky' | 'missing' | 'open';
  title: string;
  subtitle: string;
  badgeLabel: string;
  badgeTone: 'rose' | 'amber' | 'sky' | 'emerald';
  actionLabel: string;
  cariId: string;
}

export function buildCariSparklinePath(values: number[], width = 68, height = 24): string {
  const pts = values.length >= 2 ? values : values.length === 1 ? [values[0], values[0]] : [0, 0];
  const max = Math.max(...pts);
  const min = Math.min(...pts);
  const span = max - min;
  const padY = 3;
  const usableH = height - padY * 2;
  const coords = pts.map((v, i) => ({
    x: Number(((i / (pts.length - 1)) * width).toFixed(1)),
    y: Number((span === 0 ? height / 2 : padY + usableH - ((v - min) / span) * usableH).toFixed(1))
  }));
  let d = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1], curr = coords[i];
    const cx = Number(((prev.x + curr.x) / 2).toFixed(1));
    d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  return d;
}

export function buildCarilerAlertCards(cariler: Cari[], statements: CariStatement[]): CariAlertCard[] {
  const cards: CariAlertCard[] = [];
  for (const s of statements.filter(x => x.overdueAmount > 0).sort((a, b) => b.overdueAmount - a.overdueAmount).slice(0, 3)) {
    cards.push({ id: `ov_${s.id}`, kind: 'overdue', title: s.name, subtitle: `Vadesi geçen: ${Math.round(s.overdueAmount).toLocaleString('tr-TR')} ₺ · ${s.dueCount} kalem`, badgeLabel: 'Vade Gecikmesi', badgeTone: 'rose', actionLabel: 'Ekstre Gör', cariId: s.id });
  }
  for (const s of statements.filter(x => x.totalBalance > 50000).sort((a, b) => b.totalBalance - a.totalBalance).slice(0, 3)) {
    cards.push({ id: `rk_${s.id}`, kind: 'risky', title: s.name, subtitle: `Toplam borç: ${Math.round(s.totalBalance).toLocaleString('tr-TR')} ₺ · ${s.openOrders.length} açık sipariş`, badgeLabel: 'Yüksek Bakiye', badgeTone: 'amber', actionLabel: 'Ekstre Gör', cariId: s.id });
  }
  for (const c of cariler.filter(x => !x.taxNo?.trim() || !x.phone?.trim()).slice(0, 3)) {
    const missing = [!c.taxNo?.trim() ? 'VKN' : '', !c.phone?.trim() ? 'Telefon' : ''].filter(Boolean).join(' / ');
    cards.push({ id: `ms_${c.id}`, kind: 'missing', title: c.name, subtitle: `Eksik iletişim/vergi bilgisi: ${missing}`, badgeLabel: 'Eksik Bilgi', badgeTone: 'sky', actionLabel: 'Düzenle', cariId: c.id });
  }
  return cards;
}

export function filterCarilerByQuickTab(cariler: Cari[], statements: CariStatement[], tab: CarilerQuickFilter): Cari[] {
  if (tab === 'all') return cariler;
  const stMap = new Map(statements.map(s => [s.id, s]));
  return cariler.filter(c => {
    const s = stMap.get(c.id);
    if (tab === 'withBalance') return Math.abs(s?.totalBalance || 0) > 0.01;
    if (tab === 'overdue') return (s?.overdueAmount || 0) > 0;
    return !c.taxNo?.trim() || !c.phone?.trim();
  });
}

export function filterStatementsByRisk(statements: CariStatement[], risk: CariRiskFilter): CariStatement[] {
  if (risk === 'all') return statements;
  return statements.filter(s => {
    if (risk === 'risky') return s.totalBalance > 50000 || s.overdueAmount > 0;
    if (risk === 'watch') return s.totalBalance > 0 && s.totalBalance <= 50000 && s.overdueAmount <= 0;
    return s.totalBalance <= 0 && s.overdueAmount <= 0;
  });
}

export function getCariActivityPillClass(type: string): string {
  switch (type) {
    case 'ÖDEME': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'TAHSİLAT': return 'bg-teal-50 text-teal-700 border-teal-200';
    case 'ALIŞ FATURASI':
    case 'SATINALMA (Tamamlandı)': return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'SATIŞ FATURASI': return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'FASON İŞ': return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'İADE': return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'Sipariş (Açık Bekleyen)': return 'bg-amber-50 text-amber-800 border-amber-200';
    default: return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function csvCell(val: string | number | undefined): string {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

export function buildCariBalanceExportCsv(statements: CariStatement[]): string {
  const header = ['Firma Ünvanı', 'VKN', 'Açık Sipariş', 'Vadesi Geciken (₺)', 'Toplam Bakiye (₺)', 'Durum'];
  const rows = statements.map(s => [
    csvCell(s.name), csvCell(s.taxNo || ''), csvCell(s.openOrders.length),
    csvCell(s.overdueAmount.toFixed(2)), csvCell(s.totalBalance.toFixed(2)),
    csvCell(s.totalBalance <= 0 ? 'Güvenli' : s.totalBalance > 50000 ? 'Riskli' : 'Takipte')
  ].join(';'));
  return `\uFEFF${[header.map(csvCell).join(';'), ...rows].join('\n')}`;
}

export function buildCariMovementsExportCsv(activities: CariActivityItem[], nameMap: Map<string, string>): string {
  const header = ['Tarih', 'Vade', 'Belge No', 'İşlem Türü', 'Cari Hesap', 'Açıklama', 'Borç', 'Alacak', 'Bakiye', 'Döviz'];
  const rows = activities.map(m => [
    csvCell(m.date), csvCell(m.dueDate || ''), csvCell(m.documentNo), csvCell(m.type),
    csvCell(nameMap.get(m.cariId) || m.cariId), csvCell(m.description),
    csvCell(m.debit.toFixed(2)), csvCell(m.credit.toFixed(2)),
    csvCell(m.isOrder ? '' : m.runningBalance.toFixed(2)), csvCell(m.currency)
  ].join(';'));
  return `\uFEFF${[header.map(csvCell).join(';'), ...rows].join('\n')}`;
}
