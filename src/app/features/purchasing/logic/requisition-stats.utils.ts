import { Requisition } from '../../../models';

export function filterAndSortRequisitions(
  list: Requisition[],
  query: string,
  urgency: string,
  status: string,
  dept: string
): Requisition[] {
  const q = query.toLowerCase().trim();
  let res = list;
  if (q) {
    res = res.filter(
      r =>
        r.productName.toLowerCase().includes(q) ||
        (r.productCode && r.productCode.toLowerCase().includes(q)) ||
        r.requestor.toLowerCase().includes(q) ||
        (r.notes && r.notes.toLowerCase().includes(q))
    );
  }
  if (urgency !== 'All') res = res.filter(r => r.urgency === urgency);
  if (status !== 'All') res = res.filter(r => r.status === status);
  if (dept !== 'All') res = res.filter(r => r.requestor === dept);

  const urgencyWeight: Record<string, number> = { Kritik: 3, Yüksek: 2, Normal: 1 };
  return [...res].sort((a, b) => {
    if (a.status === 'Beklemede' && b.status !== 'Beklemede') return -1;
    if (a.status !== 'Beklemede' && b.status === 'Beklemede') return 1;
    const diff = (urgencyWeight[b.urgency] || 1) - (urgencyWeight[a.urgency] || 1);
    return diff !== 0 ? diff : b.date.localeCompare(a.date);
  });
}

export function computeRequisitionDepartments(list: Requisition[]): string[] {
  const depts = new Set<string>(['Üretim', 'Satınalma', 'Planlama', 'Depo/Envanter', 'Teknik Hizmetler']);
  list.forEach(r => {
    if (r.requestor) depts.add(r.requestor);
  });
  return Array.from(depts).filter(Boolean).sort();
}

export function computeRequisitionStats(all: Requisition[]) {
  const pending = all.filter(r => r.status === 'Beklemede');
  const completed = all.filter(r => r.status === 'Sipariş Geçildi');
  const cancelled = all.filter(r => r.status === 'İptal');

  const depts: Record<string, number> = {};
  pending.forEach(r => {
    const name = r.requestor || 'Birim Belirtilmedi';
    depts[name] = (depts[name] || 0) + 1;
  });
  const deptList = Object.entries(depts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  return {
    total: all.length,
    pending: pending.length,
    pendingQty: pending.reduce((sum, r) => sum + r.quantity, 0),
    completed: completed.length,
    cancelled: cancelled.length,
    kritikCount: pending.filter(r => r.urgency === 'Kritik').length,
    yuksekCount: pending.filter(r => r.urgency === 'Yüksek').length,
    normalCount: pending.filter(r => r.urgency === 'Normal').length,
    deptList
  };
}
