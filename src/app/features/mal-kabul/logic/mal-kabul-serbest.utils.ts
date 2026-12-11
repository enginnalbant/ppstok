import { Cari, CariMovement, StokHareketi, StokKarti } from '../../../models';

export interface SerbestKabulItem {
  id: string;
  productCode: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  notes: string;
}

export interface SerbestKabulPayload {
  stockUpdates: StokKarti[];
  stockMovements: StokHareketi[];
  cariMovement: CariMovement | null;
  addedProductsInfo: string[];
}

export function mergeSerbestKabulItem(
  current: SerbestKabulItem[],
  productCode: string,
  productName: string,
  qty: number,
  unitPrice: number,
  notes: string
): SerbestKabulItem[] {
  const existing = current.find(it => it.productCode === productCode && it.unitPrice === unitPrice);
  if (existing) {
    return current.map(it =>
      it.productCode === productCode && it.unitPrice === unitPrice
        ? { ...it, quantity: it.quantity + qty, notes: notes ? (it.notes ? `${it.notes}; ${notes}` : notes) : it.notes }
        : it
    );
  }
  return [
    ...current,
    {
      id: 'ski_' + Date.now().toString() + '_' + Math.floor(Math.random() * 1000),
      productCode,
      productName,
      quantity: qty,
      unitPrice,
      notes: notes || ''
    }
  ];
}

export function buildSerbestMalKabulPayload(params: {
  cari: Cari;
  date: string;
  location: string;
  personel: string;
  items: SerbestKabulItem[];
  createCariMovement: boolean;
  stokKartlari: StokKarti[];
  getUnit: (code: string, name: string) => string;
}): SerbestKabulPayload {
  const { cari, date, location, personel, items, createCariMovement, stokKartlari, getUnit } = params;
  const fis = `SRB-REC-${Math.floor(1000 + Math.random() * 9000)}`;
  let totalCariAmount = 0;
  const stockUpdates: StokKarti[] = [];
  const stockMovements: StokHareketi[] = [];
  const addedProductsInfo: string[] = [];

  for (const item of items) {
    const stk = stokKartlari.find(s => s.productCode === item.productCode);
    if (!stk) continue;
    stockUpdates.push({ ...stk, initialQty: stk.initialQty + item.quantity });
    stockMovements.push({
      id: 'sh_mk_s_' + Date.now().toString() + '_' + Math.floor(Math.random() * 1000),
      date,
      fisNo: fis,
      type: 'Giriş',
      productCode: item.productCode,
      productName: stk.productName,
      quantity: item.quantity,
      location: location || 'Merkez Depo',
      personel: personel || 'Mal Kabul Görevlisi',
      notes: `Siparişsiz / Serbest Mal Kabulü gerçekleştirildi (Çoklu Kalem). Cari: ${cari.name}. ${item.notes ? 'Not: ' + item.notes : ''}`
    });
    totalCariAmount += item.quantity * item.unitPrice;
    addedProductsInfo.push(`${item.quantity} ${getUnit(item.productCode, stk.productName)} ${stk.productName}`);
  }

  const cariMovement: CariMovement | null =
    createCariMovement && totalCariAmount > 0
      ? {
          id: 'tx_m_' + Date.now().toString(),
          cariId: cari.id,
          date,
          dueDate: date,
          type: 'ALIŞ FATURASI',
          amount: totalCariAmount,
          currency: '₺',
          description: `Serbest Mal Alımı (Çoklu Giriş) - Fiş: ${fis} - (${items.length} Kalem Ürün)`,
          documentNo: fis,
          direction: 'B'
        }
      : null;

  return { stockUpdates, stockMovements, cariMovement, addedProductsInfo };
}
