export type GridDataType = 'text' | 'id' | 'number' | 'currency' | 'date' | 'status';

export function formatCappedCount(count: number, cap = 99): string {
  if (!Number.isFinite(count) || count <= 0) return '0';
  return count > cap ? `${cap}+` : String(Math.floor(count));
}

export interface GridColumnDef {
  readonly id: string;
  readonly label: string;
  readonly dataType: GridDataType;
  readonly requiredIdentity?: boolean;
  readonly visible: boolean;
  readonly pinned?: 'left' | 'right' | null;
  readonly sortable: boolean;
  readonly filterable: boolean;
  readonly unit?: string;
  readonly currencyCode?: 'TRY' | 'USD' | 'EUR';
}

export interface GridSortSpec {
  readonly columnId: string;
  readonly direction: 'asc' | 'desc';
}

export interface GridViewPreset {
  readonly name: string;
  readonly visibleColumnIds: readonly string[];
  readonly sort: GridSortSpec | null;
  readonly query: string;
  readonly density: 'compact' | 'standard' | 'comfortable';
}

export type GridEmptyKind = 'populated' | 'no-records' | 'no-matches';

export interface GridQueryResult<T> {
  readonly rows: readonly T[];
  readonly emptyKind: GridEmptyKind;
  readonly totalSourceCount: number;
}

export function enforceRequiredIdentityColumns(
  columns: readonly GridColumnDef[],
  requestedVisibleIds: readonly string[]
): readonly string[] {
  const req = columns.filter(c => c.requiredIdentity).map(c => c.id);
  return [...new Set([...req, ...requestedVisibleIds])];
}

export function parseLocaleNumberStrict(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = trimmed.includes(',') && trimmed.includes('.')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed.replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

export function queryOperationalGrid<T extends Record<string, unknown>>(
  sourceRows: readonly T[],
  columns: readonly GridColumnDef[],
  options: { query?: string; idColumn?: string; sort?: GridSortSpec | null }
): GridQueryResult<T> {
  if (sourceRows.length === 0) {
    return { rows: [], emptyKind: 'no-records', totalSourceCount: 0 };
  }
  const q = (options.query ?? '').trim().toLocaleLowerCase('tr-TR');
  const idCol = options.idColumn ?? 'productCode';

  let filtered = [...sourceRows];
  if (q) {
    filtered = filtered
      .map(row => {
        const idVal = String(row[idCol] ?? '').toLocaleLowerCase('tr-TR');
        const allText = columns.map(c => String(row[c.id] ?? '').toLocaleLowerCase('tr-TR')).join(' ');
        const rank = idVal === q ? 0 : idVal.startsWith(q) ? 1 : allText.includes(q) ? 2 : -1;
        return { row, rank };
      })
      .filter(item => item.rank >= 0)
      .sort((a, b) => a.rank - b.rank)
      .map(item => item.row);
  }

  if (options.sort) {
    const col = columns.find(c => c.id === options.sort!.columnId);
    const mult = options.sort.direction === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      const av = a[options.sort!.columnId];
      const bv = b[options.sort!.columnId];
      if (col && (col.dataType === 'number' || col.dataType === 'currency')) {
        return ((Number(av) || 0) - (Number(bv) || 0)) * mult;
      }
      if (col && col.dataType === 'date') {
        return (Date.parse(String(av ?? '')) - Date.parse(String(bv ?? ''))) * mult;
      }
      return String(av ?? '').localeCompare(String(bv ?? ''), 'tr-TR') * mult;
    });
  }

  return {
    rows: filtered,
    emptyKind: filtered.length === 0 ? 'no-matches' : 'populated',
    totalSourceCount: sourceRows.length
  };
}

export function canRunBulkAction(
  selectedScopeIds: readonly string[],
  activeBusinessScopeId: string
): { allowed: boolean; reason?: string } {
  if (selectedScopeIds.length === 0) return { allowed: false, reason: 'En az bir satır seçilmelidir.' };
  const crossScope = selectedScopeIds.some(scope => scope !== activeBusinessScopeId);
  if (crossScope) return { allowed: false, reason: 'Farklı işletme kapsamındaki kayıtlar toplu işleme alınamaz.' };
  return { allowed: true };
}
