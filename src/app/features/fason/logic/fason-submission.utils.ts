import { Cari, CariFasonFiyat, StokHareketi, StokKarti, SubcontractingWork } from '../../../models';
import {
  getCariAbbreviationFromList,
  getNextCariFasonNo,
  getNextGeneralFasonNo
} from '../../../core/domain/order-summary.utils';
import { SelectedSubcontractingItem } from './fason-operations.utils';

export interface SubcontractingSubmissionParams {
  formValue: {
    fasonNo: string | null;
    cariFasonNo: string | null;
    subcontractorId: string | null;
    sentDate: string | null;
    expectedDate: string | null;
    notes: string | null;
  };
  items: SelectedSubcontractingItem[];
  cariler: Cari[];
  works: SubcontractingWork[];
  cariFasonFiyatlar: CariFasonFiyat[];
  stokKartlari: StokKarti[];
  today: string;
}

export interface SubcontractingSubmissionPayload {
  newWorks: SubcontractingWork[];
  priceUpdates: CariFasonFiyat[];
  stockUpdates: StokKarti[];
  stockMovements: StokHareketi[];
}

export function buildSubcontractingSubmission(
  params: SubcontractingSubmissionParams
): SubcontractingSubmissionPayload {
  const { formValue, items, cariler, works, cariFasonFiyatlar, stokKartlari, today } = params;
  const subId = formValue.subcontractorId || '';
  const sub = cariler.find(c => c.id === subId);
  const subName = sub?.name || 'Bilinmeyen Fasoncu';
  const year = new Date().getFullYear();
  const abbrev = getCariAbbreviationFromList(cariler, subId);

  const curGen = formValue.fasonNo || getNextGeneralFasonNo(works);
  const curCari = formValue.cariFasonNo || getNextCariFasonNo(cariler, works, subId);
  const genMatch = curGen.match(new RegExp(`FSN-${year}-(\\d+)`)) || curGen.match(/(\d+)$/);
  const cariMatch = curCari.match(new RegExp(`FSN-${abbrev}-${year}-(\\d+)`)) || curCari.match(/(\d+)$/);
  const genNo = `FSN-${year}-${(genMatch ? parseInt(genMatch[1], 10) : 1).toString().padStart(4, '0')}`;
  const cariNo = `FSN-${abbrev}-${year}-${(cariMatch ? parseInt(cariMatch[1], 10) : 1).toString().padStart(4, '0')}`;

  const newWorks: SubcontractingWork[] = [];
  const priceUpdates: CariFasonFiyat[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const itemPrice = item.price || 0;
    const itemCurrency = item.currency || '₺';
    newWorks.push({
      id: 'sub_' + Math.random().toString(36).substring(2, 9) + '_' + i,
      fasonNo: genNo,
      cariFasonNo: cariNo,
      productName: item.productName,
      productCode: item.productCode,
      quantity: item.quantity || 1,
      price: itemPrice,
      currency: itemCurrency,
      subcontractorId: subId,
      subcontractorName: subName,
      sentDate: formValue.sentDate || '',
      expectedDate: formValue.expectedDate || '',
      notes: formValue.notes || '',
      status: 'GÖNDERİLDİ'
    });
    const fKey = `${subId}_${item.productCode}`;
    const existing = cariFasonFiyatlar.find(f => f.id === fKey);
    if (existing) {
      const history = [...(existing.history || [])];
      const last = history.length > 0 ? history[history.length - 1] : null;
      if (!last || last.price !== itemPrice || last.currency !== itemCurrency) {
        history.push({ price: itemPrice, currency: itemCurrency, date: today, note: `${genNo} nolu fason gönderimi ile güncellendi.` });
      }
      priceUpdates.push({ ...existing, price: itemPrice, currency: itemCurrency, lastUpdated: today, history });
    } else {
      priceUpdates.push({
        id: fKey, cariId: subId, cariName: subName, productCode: item.productCode, productName: item.productName,
        price: itemPrice, currency: itemCurrency, lastUpdated: today,
        history: [{ price: itemPrice, currency: itemCurrency, date: today, note: 'İlk fiyat kaydı (Fason gönderimi).' }]
      });
    }
  }

  const stockUpdates: StokKarti[] = [];
  const stockMovements: StokHareketi[] = [];
  for (const st of stokKartlari) {
    const selectedItem = items.find(it => it.productCode === st.productCode);
    if (!selectedItem) continue;
    stockUpdates.push({ ...st, initialQty: Math.max(0, st.initialQty - selectedItem.quantity) });
    stockMovements.push({
      id: 'sh_out_' + Date.now().toString() + '_' + Math.random().toString(36).substring(2, 5),
      date: formValue.sentDate || today,
      fisNo: `FSN-SND-${newWorks[0]?.fasonNo || 'OUT'}`,
      type: 'Çıkış',
      productCode: st.productCode,
      productName: st.productName,
      quantity: selectedItem.quantity,
      location: 'Merkez Depo -> Fasoncu',
      personel: 'Fason Sevk Departmanı',
      notes: `Fason üretimi için hammadde sevk edildi. Fasoncu: ${sub?.name || ''}`
    });
  }
  return { newWorks, priceUpdates, stockUpdates, stockMovements };
}
