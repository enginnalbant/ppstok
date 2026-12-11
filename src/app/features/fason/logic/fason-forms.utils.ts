import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Cari, CariFasonFiyat, StokKarti } from '../../../models';
import { SelectedSubcontractingItem } from './fason-operations.utils';

export function createSubcontractingForm() {
  return new FormGroup({
    id: new FormControl(''),
    fasonNo: new FormControl(''),
    cariFasonNo: new FormControl(''),
    productCode: new FormControl(''),
    productName: new FormControl(''),
    quantity: new FormControl<number>(1),
    subcontractorId: new FormControl('', Validators.required),
    sentDate: new FormControl(''),
    expectedDate: new FormControl(''),
    notes: new FormControl('')
  });
}

export function createReceiveSubcontractingForm() {
  return new FormGroup({
    id: new FormControl('', Validators.required),
    receivedQty: new FormControl<number>(1, [Validators.required, Validators.min(1)]),
    receivedDate: new FormControl('', Validators.required),
    notes: new FormControl('')
  });
}

export function createEditSubcontractingForm() {
  return new FormGroup({
    id: new FormControl('', Validators.required),
    quantity: new FormControl<number>(1, [Validators.required, Validators.min(1)]),
    expectedDate: new FormControl('', Validators.required),
    notes: new FormControl(''),
    status: new FormControl<string>('GÖNDERİLDİ', Validators.required)
  });
}

const SUBCONTRACTING_FIELD_LABELS: Record<string, string> = {
  fasonNo: 'Başlangıç Fason No (Genel)',
  cariFasonNo: 'Başlangıç No (Cari Özel)',
  subcontractorId: 'Fasoncu (Cari Seçimi)',
  sentDate: 'Gönderim Tarihi',
  expectedDate: 'Beklenen Teslim Tarihi'
};

export function getInvalidSubcontractingFieldLabels(form: FormGroup): string[] {
  return Object.keys(form.controls)
    .filter(key => form.get(key)?.invalid)
    .map(key => SUBCONTRACTING_FIELD_LABELS[key] || key);
}

export function lookupFasonPriceForCari(
  cariId: string | null | undefined,
  productCode: string,
  cariFasonFiyatlar: CariFasonFiyat[],
  stokKartlari: StokKarti[]
): { price: number; currency: '₺' | '$' | '€' } {
  if (!cariId) return { price: 0, currency: '₺' };
  const found = cariFasonFiyatlar.find(f => f.cariId === cariId && f.productCode === productCode);
  if (found) return { price: found.price, currency: found.currency };
  const stock = stokKartlari.find(s => s.productCode === productCode);
  return { price: stock?.purchasePrice || 0, currency: '₺' };
}

export function toggleSubcontractingStockItem(
  current: SelectedSubcontractingItem[],
  stock: StokKarti,
  priceInfo: { price: number; currency: '₺' | '$' | '€' }
): SelectedSubcontractingItem[] {
  if (current.some(item => item.productCode === stock.productCode)) {
    return current.filter(item => item.productCode !== stock.productCode);
  }
  return [
    ...current,
    {
      productCode: stock.productCode,
      productName: stock.productName,
      quantity: 1,
      unit: stock.unit,
      price: priceInfo.price,
      currency: priceInfo.currency
    }
  ];
}

export function filterCarisByQuery(cariler: Cari[], query: string): Cari[] {
  const q = query.toLowerCase().trim();
  return q ? cariler.filter(c => c.name.toLowerCase().includes(q)) : cariler;
}

export function filterStocksByModalQuery<T extends { productName: string; productCode?: string; barcode?: string }>(
  list: T[],
  query: string
): T[] {
  const q = query.toLowerCase();
  if (!q) return list.slice(0, 50);
  return list
    .filter(
      s =>
        s.productName.toLowerCase().includes(q) ||
        (s.productCode && s.productCode.toLowerCase().includes(q)) ||
        (s.barcode && s.barcode.toLowerCase().includes(q))
    )
    .slice(0, 50);
}
