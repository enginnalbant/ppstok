import { getItemRemainingQty } from '../../../core/domain';
import type { EnrichedStock } from '../../../core/domain/stock-enrichment.utils';
import {
  wasmComputeAutoReorderBatch,
  wasmSelectBestSingleSupplier
} from '../../../core/wasm/wasm-cari-purchasing';
import type { AutoReorderItem, PlannedOrder, Requisition, Siparis } from '../../../models';

export function matchesProductIdentity(
  targetName: string,
  targetCode: string,
  pName: string,
  pCode?: string
): boolean {
  const checkName = (pName || '').trim().toLowerCase() === targetName;
  const checkCode = pCode && targetCode ? pCode.trim().toUpperCase() === targetCode : false;
  return checkName || checkCode;
}

export function computeAutoReorderProposals(
  stoklar: EnrichedStock[],
  requisitions: Requisition[],
  plannedOrders: PlannedOrder[],
  siparisler: Siparis[]
): AutoReorderItem[] {
  const pendingReqs = requisitions.filter(r => r.status === 'Beklemede');
  const activePlanned = plannedOrders.filter(p => p.stage !== 'Siparişe Dönüştürüldü');
  const activeOrders = siparisler.filter(
    o => !o.cancelled && o.siparisDurumu !== 'Tamamlandı' && o.siparisDurumu !== 'İptal Edildi'
  );
  const proposals: AutoReorderItem[] = [];

  const rows = stoklar.map(st => {
    const pName = st.productName.trim().toLowerCase();
    const pCode = st.productCode ? st.productCode.trim().toUpperCase() : '';
    const isMatch = (n: string, c?: string) => matchesProductIdentity(pName, pCode, n, c);
    const requisitionQty = pendingReqs
      .filter(r => isMatch(r.productName, r.productCode))
      .reduce((sum, r) => sum + r.quantity, 0);
    let plannedQty = 0;
    for (const pl of activePlanned) {
      plannedQty += (pl.items || [])
        .filter(i => isMatch(i.productName, i.productCode))
        .reduce((sum, i) => sum + i.quantity, 0);
    }
    let pendingOrderQty = 0;
    for (const ord of activeOrders) {
      pendingOrderQty += (ord.items || [])
        .filter(i => isMatch(i.productName, i.productCode))
        .reduce((sum, i) => sum + getItemRemainingQty(i), 0);
    }
    return { st, currentStock: st.currentStock || 0, safetyStock: st.safetyStock || 0, requisitionQty, plannedQty, pendingOrderQty };
  });

  const packed: number[] = [];
  for (const r of rows) packed.push(r.currentStock, r.safetyStock, r.requisitionQty, r.plannedQty, r.pendingOrderQty);
  const wasmBatch = wasmComputeAutoReorderBatch(packed);

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const totalCoverage = wasmBatch ? wasmBatch.coverage[i] : r.currentStock + r.requisitionQty + r.plannedQty + r.pendingOrderQty;
    const shortageQty = wasmBatch ? wasmBatch.shortage[i] : totalCoverage < r.safetyStock ? r.safetyStock - totalCoverage : 0;
    if (shortageQty > 0) {
      proposals.push({
        productName: r.st.productName,
        productCode: r.st.productCode,
        currentStock: r.currentStock,
        safetyStock: r.safetyStock,
        requisitionQty: r.requisitionQty,
        plannedQty: r.plannedQty,
        pendingOrderQty: r.pendingOrderQty,
        totalCoverage,
        shortageQty,
        suggestedQty: shortageQty,
        urgency: 'Kritik',
        requestor: 'Otomatik Reorder Motoru',
        notes: `Emniyet limiti: ${r.safetyStock}. Mevcut: ${r.currentStock}. Bekleyen Süreçler: Talep(${r.requisitionQty}) + Plan(${r.plannedQty}) + Sipariş(${r.pendingOrderQty}) = ${totalCoverage}.`,
        selected: true
      });
    }
  }
  return proposals;
}

export function computeSmartAnalysisSelection(
  pl: PlannedOrder,
  mode: 'cheapest' | 'singleSupplier'
): Record<string, number> {
  const newSelection: Record<string, number> = {};
  const cheapestIdx = (quotes: { price: number }[]): number => {
    let minIdx = 0;
    let minPrice = quotes[0].price;
    quotes.forEach((q, i) => {
      if (q.price < minPrice) {
        minPrice = q.price;
        minIdx = i;
      }
    });
    return minIdx;
  };

  if (mode === 'cheapest') {
    pl.items.forEach(item => {
      if (item.quotes && item.quotes.length > 0) {
        newSelection[item.id] = cheapestIdx(item.quotes);
      }
    });
    return newSelection;
  }

  const suppliers = new Set<string>();
  pl.items.forEach(item => item.quotes?.forEach(q => suppliers.add(q.supplier)));

  const supplierList = Array.from(suppliers);
  const qtys = pl.items.map(i => i.quantity || 0);
  const fallbacks = pl.items.map(i => i.price || 999999);
  const matrix: number[] = [];
  for (const supp of supplierList) {
    const suppLower = supp.toLowerCase();
    for (const item of pl.items) {
      const q = item.quotes?.find(quote => quote.supplier.toLowerCase() === suppLower);
      matrix.push(q ? q.price : -1);
    }
  }

  const wasmBestIdx = wasmSelectBestSingleSupplier(qtys, fallbacks, matrix, supplierList.length);
  let bestSupplier = wasmBestIdx !== null ? supplierList[wasmBestIdx] || '' : '';
  if (!bestSupplier) {
    let bestTotal = Infinity;
    supplierList.forEach(supp => {
      let currentTotal = 0;
      pl.items.forEach(item => {
        const q = item.quotes?.find(quote => quote.supplier.toLowerCase() === supp.toLowerCase());
        currentTotal += item.quantity * (q ? q.price : item.price || 999999);
      });
      if (currentTotal < bestTotal) {
        bestTotal = currentTotal;
        bestSupplier = supp;
      }
    });
  }

  if (bestSupplier) {
    pl.items.forEach(item => {
      if (item.quotes && item.quotes.length > 0) {
        const idx = item.quotes.findIndex(q => q.supplier.toLowerCase() === bestSupplier.toLowerCase());
        newSelection[item.id] = idx !== -1 ? idx : cheapestIdx(item.quotes);
      }
    });
  }
  return newSelection;
}
