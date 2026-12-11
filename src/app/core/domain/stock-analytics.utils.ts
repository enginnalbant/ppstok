import type { StokHareketi, StokKarti } from '../../models/inventory.models';
import { getWasmExports, wasmComputeInventoryValuation } from '../wasm/wasm-engine';
import { wasmComputeTrendHeights } from '../wasm/wasm-analytics';

export interface StockReportSummary {
  totalInventoryValue: number;
  deadStockCount: number;
  topValuedStocks: {
    productCode: string;
    productName: string;
    unit: string;
    currentStock: number;
    unitPrice: number;
    totalValue: number;
  }[];
  topConsumedStocks: {
    productCode: string;
    productName: string;
    unit: string;
    consumedQty: number;
    movementCount: number;
  }[];
}

export interface StockTrendPoint {
  label: string;
  quantity: number;
  isForecast: boolean;
  heightPct: number;
}

export function computeStockReportSummary(
  stocks: StokKarti[],
  movements: StokHareketi[],
  rangeDays: number,
  referenceDate: Date = new Date()
): StockReportSummary {
  const cutoffMs = rangeDays > 0 ? referenceDate.getTime() - rangeDays * 24 * 60 * 60 * 1000 : 0;
  const rangedMovements =
    rangeDays > 0
      ? movements.filter(m => {
          const t = new Date(m.date).getTime();
          return !isNaN(t) && t >= cutoffMs;
        })
      : movements;

  const activeCodes = new Set(rangedMovements.map(m => m.productCode));
  const qtys: number[] = [];
  const prices: number[] = [];
  let deadStockCount = 0;

  const valuedList = stocks.map(st => {
    const qty = Math.max(0, st.initialQty || 0);
    const unitPrice = st.purchasePrice ?? st.sellingPrice ?? 0;
    qtys.push(qty);
    prices.push(unitPrice);
    if (!activeCodes.has(st.productCode) && qty > 0) deadStockCount++;
    return {
      productCode: st.productCode,
      productName: st.productName,
      unit: st.unit || 'Adet',
      currentStock: qty,
      unitPrice,
      totalValue: qty * unitPrice
    };
  });

  const wasmTotal = wasmComputeInventoryValuation(qtys, prices);
  const totalInventoryValue =
    wasmTotal !== null ? wasmTotal : valuedList.reduce((acc, v) => acc + v.totalValue, 0);

  const topValuedStocks = valuedList
    .filter(v => v.totalValue > 0)
    .sort((a, b) => b.totalValue - a.totalValue)
    .slice(0, 5);

  const consumptionMap = new Map<string, StockReportSummary['topConsumedStocks'][number]>();
  for (const m of rangedMovements) {
    if (m.type !== 'Çıkış' && m.type !== 'Fire/Hurda') continue;
    const existing = consumptionMap.get(m.productCode);
    if (existing) {
      existing.consumedQty += m.quantity || 0;
      existing.movementCount += 1;
    } else {
      const card = stocks.find(s => s.productCode === m.productCode);
      consumptionMap.set(m.productCode, {
        productCode: m.productCode,
        productName: m.productName || card?.productName || m.productCode,
        unit: card?.unit || 'Adet',
        consumedQty: m.quantity || 0,
        movementCount: 1
      });
    }
  }

  return {
    totalInventoryValue,
    deadStockCount,
    topValuedStocks,
    topConsumedStocks: Array.from(consumptionMap.values())
      .sort((a, b) => b.consumedQty - a.consumedQty)
      .slice(0, 5)
  };
}

export function computeStockConsumptionTrend(
  stocks: StokKarti[],
  movements: StokHareketi[],
  categoryFilter = 'ALL',
  referenceDate: Date = new Date()
): StockTrendPoint[] {
  const allowedCodes =
    categoryFilter === 'ALL'
      ? null
      : new Set(stocks.filter(s => (s.category || 'Genel') === categoryFilter).map(s => s.productCode));

  const outMovements = movements.filter(
    m => (m.type === 'Çıkış' || m.type === 'Fire/Hurda') && (!allowedCodes || allowedCodes.has(m.productCode))
  );

  const rawPoints: { label: string; quantity: number; isForecast: boolean }[] = [];
  const pastValues: number[] = [];

  for (let i = 2; i >= 0; i--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const shortName = d.toLocaleDateString('tr-TR', { month: 'short' });
    const qty = outMovements
      .filter(m => (m.date || '').startsWith(ym))
      .reduce((sum, m) => sum + (m.quantity || 0), 0);
    pastValues.push(qty);
    rawPoints.push({
      label: i === 0 ? `${shortName} (Mevcut)` : shortName,
      quantity: qty,
      isForecast: false
    });
  }

  const wasm = getWasmExports();
  const avgPast = pastValues.reduce((s, v) => s + v, 0) / 3;
  const slope = (pastValues[2] - pastValues[0]) / 2;

  for (let i = 1; i <= 3; i++) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + i, 1);
    const shortName = d.toLocaleDateString('tr-TR', { month: 'short' });
    const forecast = wasm
      ? wasm.wasm_forecast_month(pastValues[0], pastValues[1], pastValues[2], i)
      : Math.max(0, Math.round(avgPast + slope * i * 0.5));
    rawPoints.push({ label: `${shortName} (Tahmin)`, quantity: forecast, isForecast: true });
  }

  const wasmHeights = wasmComputeTrendHeights(rawPoints.map(p => p.quantity));
  const maxQty = Math.max(...rawPoints.map(p => p.quantity), 1);
  return rawPoints.map((p, idx) => ({
    ...p,
    heightPct: wasmHeights
      ? wasmHeights[idx]
      : p.quantity > 0
        ? Math.max(12, Math.round((p.quantity / maxQty) * 100))
        : 6
  }));
}
