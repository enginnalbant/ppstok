import type { Siparis, SiparisKalem } from '../../models/order.models';
import { getWasmExports } from '../wasm/wasm-engine';

export function getItemReceivedQty(item?: Partial<SiparisKalem> | null): number {
  if (!item) return 0;
  return (item.deliveries || []).reduce((sum, d) => sum + (Number(d.quantity) || 0), 0);
}

export function getItemRemainingQty(item?: Partial<SiparisKalem> | null): number {
  if (!item) return 0;
  return Math.max(0, (item.quantity ?? 0) - getItemReceivedQty(item));
}

export function getItemRawTotal(item?: Partial<SiparisKalem> | null): number {
  if (!item) return 0;
  return (item.quantity ?? 0) * (item.price ?? 0);
}

export function getItemDiscountAmount(item?: Partial<SiparisKalem> | null): number {
  if (!item) return 0;
  return getItemRawTotal(item) * ((item.discountRate ?? 0) / 100);
}

export function getItemDiscountedTotal(item?: Partial<SiparisKalem> | null): number {
  if (!item) return 0;
  return getItemRawTotal(item) - getItemDiscountAmount(item);
}

export function getItemVatBase(item?: Partial<SiparisKalem> | null): number {
  if (!item) return 0;
  const discountedTotal = getItemDiscountedTotal(item);
  const vr = item.vatRate ?? 0;
  return item.vatType === 'including' ? discountedTotal / (1 + vr / 100) : discountedTotal;
}

export function getItemVatAmount(item?: Partial<SiparisKalem> | null): number {
  if (!item) return 0;
  const vr = item.vatRate ?? 0;
  const discountedTotal = getItemDiscountedTotal(item);
  return item.vatType === 'including'
    ? discountedTotal - getItemVatBase(item)
    : discountedTotal * (vr / 100);
}

function parseTevkifatFraction(rate?: string): [number, number] {
  if (!rate || rate === 'none') return [0, 0];
  const parts = rate.split('/');
  if (parts.length !== 2) return [0, 0];
  const num = parseFloat(parts[0]);
  const den = parseFloat(parts[1]);
  return !isNaN(num) && !isNaN(den) && den !== 0 ? [num, den] : [0, 0];
}

export function getItemTevkifatAmount(item?: Partial<SiparisKalem> | null): number {
  if (!item) return 0;
  const [num, den] = parseTevkifatFraction(item.tevkifatRate);
  return den !== 0 ? getItemVatAmount(item) * (num / den) : 0;
}

export function getItemTotalWithVat(item?: Partial<SiparisKalem> | null): number {
  if (!item) return 0;
  const wasm = getWasmExports();
  if (wasm) {
    return wasm.wasm_compute_item_total_with_vat(
      item.quantity ?? 0,
      item.price ?? 0,
      item.discountRate ?? 0,
      item.vatRate ?? 0,
      item.vatType === 'including' ? 1 : 0
    );
  }
  return getItemVatBase(item) + getItemVatAmount(item);
}

export function getItemNetPayable(item?: Partial<SiparisKalem> | null): number {
  if (!item) return 0;
  const wasm = getWasmExports();
  if (wasm) {
    const [num, den] = parseTevkifatFraction(item.tevkifatRate);
    return wasm.wasm_compute_item_net_payable(
      item.quantity ?? 0,
      item.price ?? 0,
      item.discountRate ?? 0,
      item.vatRate ?? 0,
      item.vatType === 'including' ? 1 : 0,
      num,
      den
    );
  }
  return getItemVatBase(item) + getItemVatAmount(item) - getItemTevkifatAmount(item);
}

export function getOrderTotalWithVat(order: Siparis): number {
  const useReceived = order.siparisDurumu === 'Tamamlandı' || order.isClosed;
  return (order.items || []).reduce((sum, item) => {
    const q = useReceived ? getItemReceivedQty(item) : (item.quantity ?? 0);
    return sum + getItemTotalWithVat({ ...item, quantity: q });
  }, 0);
}
