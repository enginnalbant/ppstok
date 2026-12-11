import {
  Delivery,
  Siparis,
  SiparisKalem,
  StokHareketi,
  StokKarti,
  SubcontractingWork
} from '../../../models';

export interface SiparisKabulPayload {
  updatedOrder: Siparis;
  updatedStock: StokKarti | null;
  stockMovement: StokHareketi;
}

export interface FasonKabulPayload {
  updatedWork: SubcontractingWork;
  updatedStock: StokKarti | null;
  stockMovement: StokHareketi;
}

export function buildSiparisMalKabulPayload(
  order: Siparis,
  item: SiparisKalem,
  qty: number,
  date: string,
  notes: string,
  stokKartlari: StokKarti[]
): SiparisKabulPayload {
  const newDel: Delivery = {
    id: 'd_mk_' + Date.now().toString(),
    date,
    quantity: qty,
    note: notes ? notes.trim() : undefined
  };

  const stk = stokKartlari.find(s => s.productCode === item.productCode);
  const updatedStock = stk ? { ...stk, initialQty: stk.initialQty + qty } : null;

  const stockMovement: StokHareketi = {
    id: 'sh_mk_' + Date.now().toString(),
    date,
    fisNo: `SIP-REC-${order.orderNo}`,
    type: 'Giriş',
    productCode: item.productCode,
    productName: item.productName,
    quantity: qty,
    location: 'Tedarikçi -> Merkez Depo',
    personel: 'Mal Kabul Görevlisi',
    notes: `Sipariş mal kabulü gerçekleştirildi. Sipariş No: ${order.orderNo}. ${notes ? 'Not: ' + notes : ''}`
  };

  const updatedItems = order.items.map(it =>
    it.id === item.id ? { ...it, deliveries: [...(it.deliveries || []), newDel] } : it
  );
  const isFull = updatedItems.every(it => {
    const received = (it.deliveries || []).reduce((sum, d) => sum + d.quantity, 0);
    return received >= it.quantity;
  });

  return {
    updatedOrder: { ...order, items: updatedItems, siparisDurumu: isFull ? 'Tamamlandı' : order.siparisDurumu },
    updatedStock,
    stockMovement
  };
}

export function buildFasonMalKabulPayload(
  fason: SubcontractingWork,
  qty: number,
  date: string,
  notes: string,
  stokKartlari: StokKarti[]
): FasonKabulPayload {
  const totalReceived = (fason.receivedQty || 0) + qty;
  const isDone = totalReceived >= fason.quantity;

  const updatedWork: SubcontractingWork = {
    ...fason,
    status: isDone ? 'TESLİM ALINDI' : fason.status,
    receivedQty: totalReceived,
    receivedDate: date,
    notes: notes ? `${fason.notes || ''}\n[Mal Kabul Notu: ${notes}]`.trim() : fason.notes
  };

  const stk = stokKartlari.find(s => s.productCode === fason.productCode);
  const updatedStock = stk ? { ...stk, initialQty: stk.initialQty + qty } : null;

  const stockMovement: StokHareketi = {
    id: 'sh_mk_f_' + Date.now().toString(),
    date,
    fisNo: `FSN-REC-${fason.fasonNo || 'IN'}`,
    type: 'Giriş',
    productCode: fason.productCode,
    productName: fason.productName,
    quantity: qty,
    location: 'Fasoncu -> Merkez Depo',
    personel: 'Mal Kabul Görevlisi',
    notes: `Fason mal kabulü gerçekleştirildi. Fason No: ${fason.fasonNo || ''}. Fasoncu: ${fason.subcontractorName || ''}. ${notes ? 'Not: ' + notes : ''}`
  };

  return { updatedWork, updatedStock, stockMovement };
}
