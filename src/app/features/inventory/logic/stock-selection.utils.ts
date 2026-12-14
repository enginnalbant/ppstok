import type { StockItem, StokKarti } from '../../../models';

export function toggleStockSelectionId(selectedIds: string[], id: string): string[] {
  return selectedIds.includes(id)
    ? selectedIds.filter(item => item !== id)
    : [...selectedIds, id];
}

export function toggleFilteredStockSelection(selectedIds: string[], visibleIds: string[]): string[] {
  if (visibleIds.length === 0) return selectedIds;
  const visibleSet = new Set(visibleIds);
  const allVisibleSelected = visibleIds.every(id => selectedIds.includes(id));
  if (allVisibleSelected) {
    return selectedIds.filter(id => !visibleSet.has(id));
  }
  const remaining = selectedIds.filter(id => !visibleSet.has(id));
  return [...remaining, ...visibleIds];
}

export function resolveBulkStockDeleteTargets(
  selectedIds: string[],
  existingStocks: Pick<StokKarti, 'id'>[]
): string[] {
  if (selectedIds.length === 0 || existingStocks.length === 0) return [];
  const existingSet = new Set(existingStocks.map(item => item.id));
  const seen = new Set<string>();
  const targets: string[] = [];
  for (const id of selectedIds) {
    if (existingSet.has(id) && !seen.has(id)) {
      seen.add(id);
      targets.push(id);
    }
  }
  return targets;
}

export function resolveZeroStockIds(existingStocks: Pick<StokKarti, 'id' | 'initialQty'>[]): string[] {
  return existingStocks
    .filter(item => Number(item.initialQty || 0) <= 0)
    .map(item => item.id);
}

export function resolveRelatedStockItemIds(
  partIds: string[],
  stockItems: Pick<StockItem, 'id' | 'partId'>[]
): string[] {
  if (partIds.length === 0 || stockItems.length === 0) return [];
  const partSet = new Set(partIds);
  return stockItems.filter(item => partSet.has(item.partId)).map(item => item.id);
}

export function pruneDeletedStockSelection(selectedIds: string[], deletedIds: string[]): string[] {
  if (deletedIds.length === 0) return selectedIds;
  const deletedSet = new Set(deletedIds);
  return selectedIds.filter(id => !deletedSet.has(id));
}

export function buildBulkStockDeleteConfirmMessage(count: number, scopeLabel = 'Seçilen'): string {
  return `${scopeLabel} ${count} adet stok kartını kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`;
}
