import type { Siparis, SiparisKalem, StokKarti } from '../../../models';

export interface OrderFormRawValue {
  id?: string | null;
  cariId?: string | null;
  date?: string | null;
  orderNo?: string | null;
  cariOrderNo?: string | null;
  vadeDays?: number | string | null;
  currency?: '₺' | '$' | '€' | null;
  notes?: string | null;
  siparisDurumu?: string | null;
}

export function createEmptyOrderFormItem(idSuffix?: string): Partial<SiparisKalem> {
  const id = idSuffix
    ? `item_${idSuffix}`
    : `item_${Date.now().toString()}_${Math.random().toString().slice(2, 5)}`;
  return {
    id,
    productCode: '',
    productName: '',
    quantity: 1,
    price: 0,
    vatRate: 20,
    vatType: 'excluding',
    discountRate: 0,
    tevkifatRate: 'none',
    deliveries: []
  };
}

export function copyOrderItemsForEdit(items: SiparisKalem[]): Partial<SiparisKalem>[] {
  return items.map(i => ({
    ...i,
    vatType: i.vatType || 'excluding',
    discountRate: i.discountRate !== undefined ? i.discountRate : 0,
    tevkifatRate: i.tevkifatRate || 'none'
  }));
}

export function filterStocksByQuery(list: StokKarti[], query: string): StokKarti[] {
  const q = query.toLowerCase().trim();
  if (!q) return list.slice(0, 10);
  return list
    .filter(s => s.productCode.toLowerCase().includes(q) || s.productName.toLowerCase().includes(q))
    .slice(0, 15);
}

export function applyOrderItemFieldChange(
  item: Partial<SiparisKalem>,
  field: keyof SiparisKalem,
  value: unknown,
  stokKartlari: StokKarti[]
): Partial<SiparisKalem> {
  const next = { ...item };
  if (field === 'quantity' || field === 'price' || field === 'vatRate' || field === 'discountRate') {
    const parsed = parseFloat(String(value));
    (next as Record<string, unknown>)[field] = isNaN(parsed) ? 0 : parsed;
  } else {
    (next as Record<string, unknown>)[field] = value;
  }

  if ((field === 'productCode' || field === 'productName') && typeof value === 'string' && value.trim()) {
    const searchVal = value.trim().toLowerCase();
    const matched = stokKartlari.find(s => s[field].toLowerCase() === searchVal);
    if (matched) {
      next.productCode = matched.productCode;
      next.productName = matched.productName;
    }
  }
  return next;
}

export function validateOrderFormItems(items: Partial<SiparisKalem>[]): string | null {
  if (!items || items.length === 0) return 'Siparişe en az 1 ürün kalemi eklemelisiniz.';
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it.productName || !it.productName.trim()) return `${i + 1}. satırda Ürün Adı boş bırakılamaz.`;
    if (it.quantity === undefined || it.quantity <= 0) return `${it.productName} için miktar 0'dan büyük olmalıdır.`;
    if (it.price === undefined || it.price < 0) return `${it.productName} için birim fiyat negatif olamaz.`;
  }
  return null;
}

export function buildSiparisFromForm(
  data: OrderFormRawValue,
  items: Partial<SiparisKalem>[],
  editing: Siparis | null
): Siparis {
  const hasVade = data.vadeDays !== null && data.vadeDays !== undefined && data.vadeDays !== '';
  return {
    id: editing ? editing.id : 's_' + Date.now().toString(),
    cariId: data.cariId!,
    date: data.date!,
    orderNo: data.orderNo!,
    cariOrderNo: data.cariOrderNo || undefined,
    vadeDays: hasVade ? Number(data.vadeDays) : null,
    currency: (data.currency || '₺') as '₺' | '$' | '€',
    notes: data.notes || undefined,
    siparisDurumu: data.siparisDurumu || 'Sipariş Verildi',
    cancelled: data.siparisDurumu === 'İptal Edildi',
    isClosed: editing?.isClosed,
    items: items.map(item => {
      const matchedOriginal = editing ? editing.items.find(orig => orig.id === item.id) : null;
      return {
        id: item.id || 'item_' + Date.now().toString() + '_' + Math.random().toString().slice(2, 6),
        productCode: item.productCode || '',
        productName: item.productName!,
        quantity: Number(item.quantity!),
        price: Number(item.price!),
        vatRate: Number(item.vatRate ?? 20),
        vatType: item.vatType || 'excluding',
        discountRate: Number(item.discountRate || 0),
        tevkifatRate: item.tevkifatRate || 'none',
        deliveries: matchedOriginal ? matchedOriginal.deliveries : (item.deliveries || [])
      };
    })
  };
}
