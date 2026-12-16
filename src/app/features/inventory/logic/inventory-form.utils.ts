import { FormControl, FormGroup, Validators } from '@angular/forms';
import { DEFAULT_ACTIVE_INVENTORY_SCOPE_ID } from '../../../core/domain/inventory-scope.utils';
import type { StokKarti } from '../../../models';

export function createStokForm() {
  return new FormGroup({
    id: new FormControl(''),
    productCode: new FormControl(''),
    productName: new FormControl('', Validators.required),
    unit: new FormControl<string>('Adet'),
    safetyStock: new FormControl<number>(10, [Validators.min(0)]),
    initialQty: new FormControl<number>(0, [Validators.min(0)]),
    notes: new FormControl(''),
    barcode: new FormControl(''),
    image: new FormControl(''),
    targetCariId: new FormControl(''),
    purchasePrice: new FormControl<number>(0),
    sellingPrice: new FormControl<number>(0),
    category: new FormControl(''),
    tags: new FormControl('')
  });
}

export function createBulkTaggingForm() {
  return new FormGroup({
    category: new FormControl(''),
    tags: new FormControl('')
  });
}

export function toStokFormValue(st: StokKarti) {
  return {
    id: st.id,
    productCode: st.productCode,
    productName: st.productName,
    unit: st.unit,
    safetyStock: st.safetyStock,
    initialQty: st.initialQty,
    notes: st.notes || '',
    barcode: st.barcode || '',
    image: st.image || '',
    targetCariId: st.targetCariId || '',
    purchasePrice: st.purchasePrice || 0,
    sellingPrice: st.sellingPrice || 0,
    category: st.category || '',
    tags: st.tags ? st.tags.join(', ') : ''
  };
}

export function parseTagString(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map(t => t.trim())
    .filter(t => t.length > 0);
}

export function buildStokFromForm(
  data: ReturnType<ReturnType<typeof createStokForm>['getRawValue']>,
  existing: StokKarti | null
): StokKarti {
  const tags = parseTagString(data.tags);
  return {
    ...(existing || {}),
    id: data.id || 'st_card_' + Date.now().toString(),
    productCode: data.productCode || 'ST-' + Math.floor(100 + Math.random() * 900),
    productName: data.productName!,
    unit: data.unit || 'Adet',
    safetyStock: Number(data.safetyStock ?? 0),
    initialQty: Number(data.initialQty ?? 0),
    notes: data.notes || undefined,
    category: data.category || undefined,
    tags: tags.length > 0 ? tags : undefined,
    catalogOnly: false,
    enteredViaCamera: true,
    activatedAt: existing?.activatedAt || new Date().toISOString(),
    inventoryScopeId: existing?.inventoryScopeId || DEFAULT_ACTIVE_INVENTORY_SCOPE_ID
  };
}

export function applyBulkTagsToList(
  stocks: StokKarti[],
  selectedIds: string[],
  category: string | null | undefined,
  rawTags: string | null | undefined
): StokKarti[] {
  const tagArray = parseTagString(rawTags);
  return stocks.map(s => {
    if (!selectedIds.includes(s.id)) return s;
    const merged = [...(s.tags || []), ...tagArray];
    return {
      ...s,
      category: category || s.category,
      tags: merged.filter((v, i, a) => a.indexOf(v) === i)
    };
  });
}
