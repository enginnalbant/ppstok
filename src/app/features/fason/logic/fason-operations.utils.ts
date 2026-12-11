import { SubcontractingOrder, SubcontractingWork } from '../../../models';

export type FasonSubTab = 'all' | 'open' | 'completed' | 'cari' | 'priceList';

export interface SelectedSubcontractingItem {
  productCode: string;
  productName: string;
  quantity: number;
  unit?: string;
  price?: number;
  currency?: '₺' | '$' | '€';
}

export interface FasonStats {
  activeCount: number;
  openCount: number;
  completedCount: number;
  totalSent: number;
  totalReceived: number;
  completionRatio: number;
}

export function computeFasonStats(works: SubcontractingWork[]): FasonStats {
  let activeCount = 0;
  let openCount = 0;
  let completedCount = 0;
  let totalSent = 0;
  let totalReceived = 0;
  for (const w of works) {
    if (w.status !== 'TESLİM ALINDI' && w.status !== 'İPTAL') activeCount++;
    if (w.status !== 'TESLİM ALINDI') openCount++;
    else completedCount++;
    totalSent += w.quantity;
    totalReceived += w.receivedQty || 0;
  }
  const completionRatio = totalSent > 0 ? (totalReceived / totalSent) * 100 : 0;
  return { activeCount, openCount, completedCount, totalSent, totalReceived, completionRatio };
}

export function filterSubWorks(
  list: SubcontractingWork[],
  tab: FasonSubTab,
  cariId: string
): SubcontractingWork[] {
  if (tab === 'open') return list.filter(w => w.status !== 'TESLİM ALINDI');
  if (tab === 'completed') return list.filter(w => w.status === 'TESLİM ALINDI');
  if (tab === 'cari' && cariId) return list.filter(w => w.subcontractorId === cariId);
  return list;
}

export function groupSubWorksByOrder(list: SubcontractingWork[]): SubcontractingOrder[] {
  const groups: Record<string, SubcontractingOrder> = {};
  for (const work of list) {
    const fasonNo = work.fasonNo || 'FSN-GEN';
    if (!groups[fasonNo]) {
      groups[fasonNo] = {
        fasonNo,
        cariFasonNo: work.cariFasonNo,
        subcontractorName: work.subcontractorName || 'Bilinmiyor',
        items: []
      };
    }
    groups[fasonNo].items.push(work);
  }
  return Object.values(groups);
}
