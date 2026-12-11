import type { PartCategory, Siparis, StockItem, StokKarti, SupplierPart } from '../../../models';

export interface ProductDeleteValidation {
  canDelete: boolean;
  reasons: string[];
}

export interface ProductSearchFilter {
  query?: string;
  category?: string;
  supplierId?: string;
  includeArchived?: boolean;
  onlyCritical?: boolean;
}

export function buildCategoryPath(
  name: string,
  parentId: string | null | undefined,
  categories: PartCategory[]
): string {
  const cleanName = name.trim();
  if (!parentId) return cleanName;
  const visited = new Set<string>();
  const chain: string[] = [cleanName];
  let currId: string | null | undefined = parentId;
  while (currId && !visited.has(currId)) {
    visited.add(currId);
    const parent = categories.find(c => c.id === currId);
    if (!parent) break;
    chain.unshift(parent.name);
    currId = parent.parentId;
  }
  return chain.join(' / ');
}

export function validatePartDeletion(
  part: StokKarti,
  stockItems: StockItem[],
  orders: Siparis[],
  allParts: StokKarti[]
): ProductDeleteValidation {
  const reasons: string[] = [];
  const activeStockQty = stockItems
    .filter(si => si.partId === part.id || si.productCode === part.productCode)
    .reduce((sum, si) => sum + Math.max(0, si.quantity), 0);

  if (activeStockQty > 0 || (part.initialQty || 0) > 0) {
    reasons.push(`Üründe aktif fiziksel stok bulunuyor (${Math.max(activeStockQty, part.initialQty || 0)} ${part.unit}). Önce sıfırlayın veya arşivleyin.`);
  }

  const hasOpenOrders = orders.some(
    o =>
      !o.cancelled &&
      !o.isClosed &&
      (o.items || []).some(it => it.productCode === part.productCode)
  );
  if (hasOpenOrders) {
    reasons.push('Ürüne bağlı açık satın alma siparişi bulunduğu için silinemez.');
  }

  const childVariants = allParts.filter(p => p.variantOfId === part.id);
  if (childVariants.length > 0) {
    reasons.push(`Bu ürüne bağlı ${childVariants.length} adet alt varyant tanımlı.`);
  }

  return { canDelete: reasons.length === 0, reasons };
}

export function filterProductsUnified(
  parts: StokKarti[],
  filter: ProductSearchFilter,
  supplierParts: SupplierPart[],
  stockItems: StockItem[],
  locationMap: Map<string, string>
): StokKarti[] {
  const q = (filter.query || '').trim().toLowerCase();
  const cat = (filter.category || '').trim().toLowerCase();

  return parts.filter(part => {
    if (!filter.includeArchived && part.archived) return false;
    if (filter.onlyCritical && (part.initialQty || 0) > (part.safetyStock || 0)) return false;

    if (cat && cat !== 'all') {
      const partCat = (part.category || '').toLowerCase();
      if (partCat !== cat && part.categoryId?.toLowerCase() !== cat) return false;
    }

    if (filter.supplierId && filter.supplierId !== 'all') {
      const matchesPrimary = part.targetCariId === filter.supplierId;
      const matchesSupplierPart = supplierParts.some(
        sp => sp.cariId === filter.supplierId && (sp.partId === part.id || sp.productCode === part.productCode)
      );
      if (!matchesPrimary && !matchesSupplierPart) return false;
    }

    if (!q) return true;

    const partSuppliers = supplierParts.filter(
      sp => sp.partId === part.id || sp.productCode === part.productCode
    );
    const partLocations = stockItems
      .filter(si => si.partId === part.id || si.productCode === part.productCode)
      .map(si => locationMap.get(si.locationId) || '')
      .join(' ');

    const haystack = [
      part.productName,
      part.productCode,
      part.sku,
      part.barcode,
      part.manufacturer,
      part.mpn,
      part.category,
      part.description,
      part.notes,
      ...(part.tags || []),
      ...partSuppliers.map(sp => `${sp.cariName} ${sp.supplierSku}`),
      partLocations
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export function resolvePartVariantsAndRelations(
  part: StokKarti,
  allParts: StokKarti[]
): { variants: StokKarti[]; related: StokKarti[] } {
  const variants = allParts.filter(p => p.variantOfId === part.id);
  const relIds = new Set(part.relatedPartIds || []);
  const related = allParts.filter(p => relIds.has(p.id));
  return { variants, related };
}
