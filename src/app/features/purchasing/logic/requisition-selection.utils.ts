import type { Requisition } from '../../../models';

export function toggleSelectionId(selectedIds: string[], id: string): string[] {
  return selectedIds.includes(id)
    ? selectedIds.filter(item => item !== id)
    : [...selectedIds, id];
}

export function toggleFilteredSelection(selectedIds: string[], visibleIds: string[]): string[] {
  if (visibleIds.length === 0) return selectedIds;
  const visibleSet = new Set(visibleIds);
  const allVisibleSelected = visibleIds.every(id => selectedIds.includes(id));
  if (allVisibleSelected) {
    return selectedIds.filter(id => !visibleSet.has(id));
  }
  const remaining = selectedIds.filter(id => !visibleSet.has(id));
  return [...remaining, ...visibleIds];
}

export function resolveBulkDeleteTargets(
  selectedIds: string[],
  existingRequisitions: Pick<Requisition, 'id'>[]
): string[] {
  if (selectedIds.length === 0 || existingRequisitions.length === 0) return [];
  const existingSet = new Set(existingRequisitions.map(item => item.id));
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

export function pruneDeletedSelection(selectedIds: string[], deletedIds: string[]): string[] {
  if (deletedIds.length === 0) return selectedIds;
  const deletedSet = new Set(deletedIds);
  return selectedIds.filter(id => !deletedSet.has(id));
}

export function buildBulkDeleteConfirmMessage(count: number): string {
  return `Seçilen ${count} adet satınalma talebini kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`;
}
