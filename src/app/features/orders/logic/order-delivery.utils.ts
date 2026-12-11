import type { Delivery, Siparis, SiparisKalem, StokHareketi, StokKarti } from '../../../models';

export interface AddDeliveryInput {
  order: Siparis;
  item: SiparisKalem;
  qty: number;
  date: string;
  note: string;
  stokKartlari: StokKarti[];
  siparisler: Siparis[];
  now?: number;
}

export interface AddDeliveryResult {
  updatedOrder: Siparis;
  updatedItem: SiparisKalem;
  updatedSiparisler: Siparis[];
  updatedStok: StokKarti | null;
  stockMovement: StokHareketi;
}

export interface DeleteDeliveryInput {
  order: Siparis;
  item: SiparisKalem;
  delId: string;
  stokKartlari: StokKarti[];
  stokHareketleri: StokHareketi[];
  siparisler: Siparis[];
}

export interface DeleteDeliveryResult {
  updatedOrder: Siparis;
  updatedItem: SiparisKalem;
  updatedSiparisler: Siparis[];
  updatedStok: StokKarti | null;
  movementToDeleteId: string | null;
}

function areAllOrderItemsFulfilled(items: SiparisKalem[]): boolean {
  return items.every(it => {
    const received = (it.deliveries || []).reduce((sum, d) => sum + d.quantity, 0);
    return received >= it.quantity;
  });
}

export function buildAddDeliveryPayload(input: AddDeliveryInput): AddDeliveryResult {
  const { order, item, qty, date, note, stokKartlari, siparisler } = input;
  const ts = (input.now ?? Date.now()).toString();

  const newDel: Delivery = {
    id: 'd_' + ts,
    date,
    quantity: qty,
    note: note ? note.trim() : undefined
  };

  const stk = stokKartlari.find(s => s.productCode === item.productCode);
  const updatedStok: StokKarti | null = stk ? { ...stk, initialQty: stk.initialQty + qty } : null;

  const stockMovement: StokHareketi = {
    id: 'sh_del_' + ts,
    date,
    fisNo: `SIP-REC-${order.orderNo}`,
    type: 'Giriş',
    productCode: item.productCode,
    productName: item.productName,
    quantity: qty,
    location: 'Tedarikçi -> Merkez Depo',
    personel: 'Mal Kabul Görevlisi',
    notes: `Sipariş teslimatı alındı. Sipariş No: ${order.orderNo}. ${note ? 'Not: ' + note : ''}`
  };

  const updatedSiparisler = siparisler.map(o => {
    if (o.id !== order.id) return o;
    const updatedItems = o.items.map(it =>
      it.id === item.id ? { ...it, deliveries: [...(it.deliveries || []), newDel] } : it
    );
    const isFull = areAllOrderItemsFulfilled(updatedItems);
    return {
      ...o,
      items: updatedItems,
      siparisDurumu: isFull ? 'Tamamlandı' : o.siparisDurumu
    };
  });

  const updatedOrder = updatedSiparisler.find(o => o.id === order.id)!;
  const updatedItem = updatedOrder.items.find(it => it.id === item.id)!;

  return { updatedOrder, updatedItem, updatedSiparisler, updatedStok, stockMovement };
}

export function buildDeleteDeliveryPayload(input: DeleteDeliveryInput): DeleteDeliveryResult {
  const { order, item, delId, stokKartlari, stokHareketleri, siparisler } = input;
  const targetDel = item.deliveries.find(d => d.id === delId);

  let updatedStok: StokKarti | null = null;
  let movementToDeleteId: string | null = null;

  if (targetDel) {
    const stk = stokKartlari.find(s => s.productCode === item.productCode);
    if (stk) {
      updatedStok = { ...stk, initialQty: Math.max(0, stk.initialQty - targetDel.quantity) };
    }
    const mv = stokHareketleri.find(
      m => m.quantity === targetDel.quantity && m.productCode === item.productCode && m.type === 'Giriş'
    );
    if (mv) {
      movementToDeleteId = mv.id;
    }
  }

  const updatedSiparisler = siparisler.map(o => {
    if (o.id !== order.id) return o;
    const updatedItems = o.items.map(it =>
      it.id === item.id ? { ...it, deliveries: it.deliveries.filter(d => d.id !== delId) } : it
    );
    const isFull = areAllOrderItemsFulfilled(updatedItems);
    return {
      ...o,
      items: updatedItems,
      siparisDurumu: !isFull && o.siparisDurumu === 'Tamamlandı' ? 'Sevk Edildi' : o.siparisDurumu
    };
  });

  const updatedOrder = updatedSiparisler.find(o => o.id === order.id)!;
  const updatedItem = updatedOrder.items.find(it => it.id === item.id)!;

  return { updatedOrder, updatedItem, updatedSiparisler, updatedStok, movementToDeleteId };
}
