import { AutoReorderItem, PlannedOrder, Requisition, Siparis } from '../../../models';

export function buildAutoReorderRequisition(item: AutoReorderItem, today: string): Requisition {
  return {
    id: 're_' + Math.random().toString(36).substring(2, 9),
    productName: item.productName,
    productCode: item.productCode,
    quantity: item.suggestedQty,
    urgency: item.urgency,
    requestor: item.requestor || 'Otomatik Reorder Motoru',
    date: today,
    status: 'Beklemede',
    notes: item.notes || 'Otomatik Reorder Motoru tarafından eklendi.'
  };
}

export function buildQuickCriticalRequisition(
  st: any,
  today: string,
  requestor: string,
  notes: string,
  quantity: number,
  urgency: Requisition['urgency'] = 'Kritik'
): Requisition {
  return {
    id: 're_' + Math.random().toString(36).substring(2, 9),
    productName: st.productName,
    productCode: st.productCode || undefined,
    quantity,
    urgency,
    requestor,
    date: today,
    status: 'Beklemede',
    notes
  };
}

export function buildGroupedPlannedOrder(
  selectedReqs: Requisition[],
  today: string,
  title: string,
  notes: string,
  priority: PlannedOrder['priority'] = 'Orta',
  idPrefix = 'pl_'
): PlannedOrder {
  return {
    id: idPrefix + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    title,
    plannedDate: today,
    priority,
    currency: '₺',
    notes,
    stage: 'Draft',
    items: selectedReqs.map(r => ({
      id: 'pli_' + Math.random().toString(36).substring(2, 9),
      productName: r.productName,
      productCode: r.productCode || '',
      quantity: r.quantity,
      price: 0,
      quotes: [],
      targetCariId: 'manual'
    }))
  };
}

export function buildSiparisFromApprovedPlan(pl: PlannedOrder, orderCount: number, today: string): Siparis {
  const nextNo = `SIP-PO-${new Date().getFullYear()}-${(orderCount + 1).toString().padStart(4, '0')}`;
  return {
    id: Math.random().toString(36).substring(2, 9),
    cariId: pl.items[0]?.targetCariId || '',
    date: today,
    orderNo: nextNo,
    vadeDays: 30,
    currency: pl.currency,
    notes: `[Onaylı Planlamadan] ${pl.title}\nNotlar: ${pl.notes || ''}`,
    items: pl.items.map(it => ({
      id: Math.random().toString(36).substring(2, 9),
      productCode: it.productCode || '',
      productName: it.productName,
      quantity: it.quantity,
      price: it.price,
      vatRate: 20,
      vatType: 'excluding',
      discountRate: 0,
      tevkifatRate: 'none',
      deliveries: []
    }))
  };
}

export function buildRestoredRequisition(
  productName: string,
  productCode: string | undefined,
  quantity: number,
  today: string
): Requisition {
  return {
    id: 'req_' + Date.now() + Math.random(),
    productName,
    productCode,
    quantity,
    urgency: 'Normal',
    requestor: 'Sistem',
    date: today,
    status: 'Beklemede',
    notes: 'Sipariş planlama sihirbazından iade edildi.'
  };
}
