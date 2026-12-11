import { Cari, PlannedOrder, PlannedOrderItem } from '../../../models';

export function extractGroupSuppliers(pl: PlannedOrder | null): string[] {
  if (!pl) return [];
  const suppliers = new Set<string>();
  pl.items.forEach(item => item.quotes?.forEach(q => suppliers.add(q.supplier)));
  return Array.from(suppliers);
}

export function computeSupplierFormItems(
  pl: PlannedOrder | null,
  supplier: string,
  selected: Record<string, number>
) {
  if (!pl || !supplier) return [];
  return pl.items
    .filter(item => {
      const idx = selected[item.id];
      return idx !== undefined && item.quotes?.[idx]?.supplier.toLowerCase() === supplier.toLowerCase();
    })
    .map(item => {
      const q = item.quotes![selected[item.id]!];
      return {
        productName: item.productName,
        productCode: item.productCode || 'STK-GENEL',
        quantity: item.quantity,
        price: q.price,
        total: item.quantity * q.price
      };
    });
}

export function computeSelectedApprovalTotal(
  pl: PlannedOrder | null,
  selected: Record<string, number>
): number {
  if (!pl) return 0;
  return pl.items.reduce((sum, item) => {
    const idx = selected[item.id];
    return idx !== undefined && item.quotes?.[idx] ? sum + item.quantity * item.quotes[idx].price : sum;
  }, 0);
}

export function buildApprovedVendorPlans(
  activeGroup: PlannedOrder,
  selectedMapping: Record<string, number>,
  cariler: Cari[]
): PlannedOrder[] {
  const itemsBySupplier: Record<
    string,
    { productItem: PlannedOrderItem; quote: { supplier: string; price: number } }[]
  > = {};

  activeGroup.items.forEach(item => {
    const idx = selectedMapping[item.id];
    if (idx !== undefined && item.quotes?.[idx]) {
      const quote = item.quotes[idx];
      if (!itemsBySupplier[quote.supplier]) itemsBySupplier[quote.supplier] = [];
      itemsBySupplier[quote.supplier].push({ productItem: item, quote });
    }
  });

  return Object.entries(itemsBySupplier).map(([supplierName, items]) => {
    const targetCari = cariler.find(c => c.name.toLowerCase() === supplierName.toLowerCase());
    return {
      id: 'confirmed_' + Math.random().toString(36).substring(2, 9),
      title: `${activeGroup.title} (${supplierName})`,
      plannedDate: activeGroup.plannedDate,
      priority: activeGroup.priority,
      currency: activeGroup.currency,
      notes: activeGroup.notes,
      stage: 'Onaylandı' as const,
      items: items.map(it => ({
        ...it.productItem,
        price: it.quote.price,
        targetCariId: targetCari?.id || ''
      }))
    };
  });
}
