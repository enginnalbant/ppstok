import { Cari } from '../../../models';
import type { CariActivityItem } from './cari-activities.utils';

export interface CariActivityFilters {
  cariId: string;
  query: string;
  startDate: string;
  endDate: string;
  typeFilter: string;
  vadeFilter: string;
}

function matchesTypeFilter(type: string, typeFilter: string): boolean {
  const t = type.toUpperCase();
  if (typeFilter === 'SATINALMA') return t.includes('ALIŞ') || t.includes('SATINALMA') || t.includes('PURCHASE');
  if (typeFilter === 'SATIŞ') return t.includes('SATIŞ') || t.includes('SALE');
  if (typeFilter === 'FASON') return t.includes('FASON');
  if (typeFilter === 'TAHSILAT_ODEME') {
    return t.includes('ÖDEME') || t.includes('TAHSİLAT') || t.includes('PAYMENT') || t.includes('COLLECTION');
  }
  if (typeFilter === 'DIGER') {
    return t.includes('İADE') || t.includes('İSKONTO') || t.includes('DEKONT') || t.includes('RETURN') || t.includes('DISCOUNT');
  }
  return false;
}

export function filterAndEnrichCariActivities(
  rawActivities: CariActivityItem[],
  cariler: Cari[],
  filters: CariActivityFilters,
  today: string,
  sevenDaysStr: string
): CariActivityItem[] {
  const query = filters.query.toLowerCase().trim();
  let list = rawActivities;

  if (filters.cariId) list = list.filter(a => a.cariId === filters.cariId);
  if (filters.startDate) list = list.filter(a => a.date >= filters.startDate);
  if (filters.endDate) list = list.filter(a => a.date <= filters.endDate);
  if (filters.typeFilter !== 'ALL') list = list.filter(a => matchesTypeFilter(a.type, filters.typeFilter));

  if (filters.vadeFilter !== 'ALL') {
    list = list.filter(a => {
      const dueDate = a.dueDate || a.date;
      if (filters.vadeFilter === 'VADESI_GELMIS') return dueDate === today;
      if (filters.vadeFilter === 'YAKLASAN') return dueDate > today && dueDate <= sevenDaysStr;
      if (filters.vadeFilter === 'VADESI_GECMIS') return dueDate < today;
      return true;
    });
  }

  if (query) {
    const cariNameMap = new Map(cariler.map(c => [c.id, c.name.toLowerCase()]));
    list = list.filter(a => {
      const cariName = cariNameMap.get(a.cariId) || '';
      return (
        a.description?.toLowerCase().includes(query) ||
        a.documentNo?.toLowerCase().includes(query) ||
        a.type?.toLowerCase().includes(query) ||
        cariName.includes(query)
      );
    });
  }

  if (filters.cariId) {
    let running = 0;
    const asc = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const enriched = asc.map(a => {
      if (!a.isOrder) running += a.credit - a.debit;
      return { ...a, runningBalance: running };
    });
    return enriched.sort((a, b) => b.date.localeCompare(a.date));
  }

  return [...list].sort((a, b) => b.date.localeCompare(a.date));
}
