import type { StokHareketi, StokKarti } from '../../../models';

export interface StockMovementTotals {
  totalIn: number;
  totalOut: number;
}

export function filterStockMovements(
  movements: StokHareketi[],
  searchQuery: string,
  typeFilter: string,
  productCodeFilter: string,
  limit = 50
): StokHareketi[] {
  let list = movements;
  const query = (searchQuery || '').toLowerCase();

  if (productCodeFilter) {
    list = list.filter(m => m.productCode === productCodeFilter);
  }

  if (typeFilter) {
    list = list.filter(m => {
      if (typeFilter === 'in' || typeFilter === 'Giriş') return m.type === 'Giriş';
      if (typeFilter === 'out' || typeFilter === 'Çıkış') return m.type === 'Çıkış';
      if (typeFilter === 'waste' || typeFilter === 'Fire/Hurda') return m.type === 'Fire/Hurda';
      if (typeFilter === 'return' || typeFilter === 'İade') return m.type === 'İade';
      if (typeFilter === 'transfer' || typeFilter === 'Transfer') return m.type === 'Transfer';
      if (typeFilter === 'adjust' || typeFilter === 'Düzeltme') return m.type === 'Düzeltme';
      return m.type === typeFilter;
    });
  }

  if (query) {
    list = list.filter(
      m =>
        m.fisNo?.toLowerCase().includes(query) ||
        m.productCode?.toLowerCase().includes(query) ||
        m.productName?.toLowerCase().includes(query) ||
        (m.location && m.location.toLowerCase().includes(query)) ||
        (m.personel && m.personel.toLowerCase().includes(query)) ||
        (m.notes && m.notes.toLowerCase().includes(query))
    );
  }

  return [...list].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}

export function getMovementsForStock(movements: StokHareketi[], productCode: string): StokHareketi[] {
  return movements
    .filter(m => m.productCode === productCode)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function computeStockMovementTotals(movements: StokHareketi[]): StockMovementTotals {
  let totalIn = 0;
  let totalOut = 0;
  for (const m of movements) {
    if (m.type === 'Giriş') {
      totalIn += m.quantity;
    } else if (m.type === 'Çıkış' || m.type === 'Fire/Hurda' || m.type === 'Transfer' || m.type === 'İade') {
      totalOut += m.quantity;
    } else if (m.type === 'Düzeltme' && m.previousQty !== undefined && m.resultingQty !== undefined) {
      const delta = m.resultingQty - m.previousQty;
      if (delta >= 0) totalIn += delta;
      else totalOut += Math.abs(delta);
    }
  }
  return { totalIn, totalOut };
}

export function applyMovementQuantityDelta(
  currentQty: number,
  type: StokHareketi['type'],
  quantity: number
): number {
  if (type === 'Giriş') {
    return currentQty + quantity;
  }
  if (type === 'Çıkış' || type === 'Fire/Hurda' || type === 'İade') {
    return Math.max(0, currentQty - quantity);
  }
  if (type === 'Düzeltme') {
    return Math.max(0, quantity);
  }
  return currentQty;
}

export function revertMovementQuantityDelta(
  currentQty: number,
  type: StokHareketi['type'],
  quantity: number,
  previousQty?: number
): number {
  if (type === 'Giriş') {
    return Math.max(0, currentQty - quantity);
  }
  if (type === 'Çıkış' || type === 'Fire/Hurda' || type === 'İade') {
    return currentQty + quantity;
  }
  if (type === 'Düzeltme' && previousQty !== undefined) {
    return Math.max(0, previousQty);
  }
  return currentQty;
}

export function createFallbackStockCard(productCode: string, movements: StokHareketi[]): StokKarti {
  return {
    id: 'temp',
    productCode,
    productName: movements.find(m => m.productCode === productCode)?.productName || 'Bilinmeyen Ürün',
    category: 'Diğer',
    unit: 'Adet',
    initialQty: 0,
    safetyStock: 0
  };
}
