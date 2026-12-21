import type { ExchangeRateSnapshot, Siparis, SiparisKalem } from '../../models/order.models';
import {
  CURRENCY_RATES_TO_TRY,
  UnsupportedCurrencyError,
  normalizeCurrency,
  type NormalizedCurrency
} from './currency.utils';
import { DomainError } from './domain-errors.utils';
import { getItemReceivedQty } from './order-math.utils';

export interface LineFinancialBreakdown {
  quantity: number;
  unitPrice: number;
  rawTotal: number;
  discountAmount: number;
  discountedTotal: number;
  vatBase: number;
  vatAmount: number;
  tevkifatAmount: number;
  totalWithVat: number;
  netPayable: number;
}

export interface FinancialTotals {
  rawTotal: number;
  discountTotal: number;
  vatBaseTotal: number;
  vatTotal: number;
  tevkifatTotal: number;
  totalWithVat: number;
  netPayable: number;
}

export interface ResolvedExchangeRate extends ExchangeRateSnapshot {
  locked: boolean;
}

export interface OrderFinancialSummary {
  currency: NormalizedCurrency;
  isFinalized: boolean;
  fx: ResolvedExchangeRate;
  ordered: FinancialTotals;
  delivered: FinancialTotals;
  payable: FinancialTotals;
  orderedTry: number;
  deliveredTry: number;
  payableTry: number;
}

export interface OrderFinancialExportRow {
  orderNo: string;
  cariName: string;
  currency: NormalizedCurrency;
  isFinalized: boolean;
  orderedNetPayable: number;
  deliveredNetPayable: number;
  finalizedPayable: number;
  payableTry: number;
  fxRate: number;
  fxDate: string;
  fxSource: string;
}

export function roundKurus(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  const rounded = Math.sign(amount) * Math.round((Math.abs(amount) + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function parseStrictTevkifat(rate?: string): [number, number] {
  if (!rate || rate === 'none') return [0, 0];
  const parts = rate.split('/');
  if (parts.length !== 2) return [0, 0];
  const num = Number(parts[0]);
  const den = Number(parts[1]);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0 || num < 0 || num > den) return [0, 0];
  return [num, den];
}

export function computeLineFinancials(item?: Partial<SiparisKalem> | null, qtyOverride?: number): LineFinancialBreakdown {
  const quantity = Math.max(0, Number(qtyOverride ?? item?.quantity ?? 0) || 0);
  const unitPrice = Math.max(0, Number(item?.price ?? item?.unitPrice ?? 0) || 0);
  const discountRate = Math.min(100, Math.max(0, Number(item?.discountRate ?? 0) || 0));
  const vatRate = Math.max(0, Number(item?.vatRate ?? 0) || 0);

  const rawTotal = roundKurus(quantity * unitPrice);
  const discountAmount = roundKurus(rawTotal * (discountRate / 100));
  const discountedTotal = roundKurus(rawTotal - discountAmount);
  const isIncluding = item?.vatType === 'including';
  const vatBase = isIncluding ? roundKurus(discountedTotal / (1 + vatRate / 100)) : discountedTotal;
  const vatAmount = isIncluding ? roundKurus(discountedTotal - vatBase) : roundKurus(vatBase * (vatRate / 100));
  const [num, den] = parseStrictTevkifat(item?.tevkifatRate);
  const tevkifatAmount = den > 0 ? roundKurus(vatAmount * (num / den)) : 0;
  const totalWithVat = roundKurus(vatBase + vatAmount);
  const netPayable = roundKurus(totalWithVat - tevkifatAmount);
  return { quantity, unitPrice, rawTotal, discountAmount, discountedTotal, vatBase, vatAmount, tevkifatAmount, totalWithVat, netPayable };
}

function sumBreakdowns(lines: LineFinancialBreakdown[]): FinancialTotals {
  let rawTotal = 0, discountTotal = 0, vatBaseTotal = 0, vatTotal = 0, tevkifatTotal = 0, totalWithVat = 0, netPayable = 0;
  for (const l of lines) {
    rawTotal = roundKurus(rawTotal + l.rawTotal);
    discountTotal = roundKurus(discountTotal + l.discountAmount);
    vatBaseTotal = roundKurus(vatBaseTotal + l.vatBase);
    vatTotal = roundKurus(vatTotal + l.vatAmount);
    tevkifatTotal = roundKurus(tevkifatTotal + l.tevkifatAmount);
    totalWithVat = roundKurus(totalWithVat + l.totalWithVat);
    netPayable = roundKurus(netPayable + l.netPayable);
  }
  return { rawTotal, discountTotal, vatBaseTotal, vatTotal, tevkifatTotal, totalWithVat, netPayable };
}

export function isOrderFinalized(order: Partial<Siparis>): boolean {
  return Boolean(order.finalizedAt) || order.siparisDurumu === 'Tamamlandı' || Boolean(order.isClosed);
}

function resolveCurrencyStrict(currency?: string | null): NormalizedCurrency {
  if (!currency || !String(currency).trim()) return 'TRY';
  const norm = normalizeCurrency(currency);
  if (!norm) throw new UnsupportedCurrencyError(String(currency));
  return norm;
}

export function resolveOrderFxRate(
  order: Siparis,
  liveRates?: Partial<Record<NormalizedCurrency, number>>
): ResolvedExchangeRate {
  const currency = resolveCurrencyStrict(order.currency);
  const finalized = isOrderFinalized(order);
  const snap = order.fxSnapshot;
  if (snap && snap.currency === currency && Number.isFinite(snap.rateToTry) && snap.rateToTry > 0) {
    return { ...snap, locked: finalized || Boolean(snap.lockedAt) };
  }
  const live = liveRates?.[currency];
  const rateToTry = currency === 'TRY' ? 1 : Number.isFinite(live) && (live ?? 0) > 0 ? live! : CURRENCY_RATES_TO_TRY[currency];
  return { currency, rateToTry, fxDate: order.date || '', fxSource: currency === 'TRY' ? 'BASE_TRY' : live ? 'LIVE_OVERRIDE' : 'SYSTEM_DEFAULT', locked: false };
}

export function computeOrderFinancialSummary(
  order: Siparis,
  liveRates?: Partial<Record<NormalizedCurrency, number>>
): OrderFinancialSummary {
  const fx = resolveOrderFxRate(order, liveRates);
  const items = order.items || [];
  const ordered = sumBreakdowns(items.map(it => computeLineFinancials(it, it.quantity ?? 0)));
  const delivered = sumBreakdowns(items.map(it => computeLineFinancials(it, getItemReceivedQty(it))));
  const isFinalized = isOrderFinalized(order);
  const basePayable = isFinalized ? delivered : ordered;
  const lockedPayableAmount =
    isFinalized && Number.isFinite(order.finalizedPayableAmount) ? roundKurus(order.finalizedPayableAmount!) : basePayable.netPayable;
  const payable: FinancialTotals = { ...basePayable, netPayable: lockedPayableAmount };
  const payableTry =
    isFinalized && Number.isFinite(order.finalizedPayableTry)
      ? roundKurus(order.finalizedPayableTry!)
      : roundKurus(payable.netPayable * fx.rateToTry);

  return { currency: fx.currency, isFinalized, fx, ordered, delivered, payable, orderedTry: roundKurus(ordered.netPayable * fx.rateToTry), deliveredTry: roundKurus(delivered.netPayable * fx.rateToTry), payableTry };
}

export function finalizeOrderFinancials(
  order: Siparis,
  fxInput: { rateToTry?: number; fxDate: string; fxSource: string; finalizedAt: string }
): Siparis {
  if (order.finalizedAt) {
    throw new DomainError('VALIDATION_ERROR', 'Kesinleşmiş belgenin kuru ve ödenecek tutarı sonradan değiştirilemez.');
  }
  const currency = resolveCurrencyStrict(order.currency);
  const rateToTry = currency === 'TRY' ? 1 : Number(fxInput.rateToTry ?? order.fxSnapshot?.rateToTry ?? CURRENCY_RATES_TO_TRY[currency]);
  if (!Number.isFinite(rateToTry) || rateToTry <= 0) {
    throw new DomainError('VALIDATION_ERROR', 'Kesinleştirme için geçerli bir pozitif döviz kuru zorunludur.');
  }
  const fxSnapshot: ExchangeRateSnapshot = { currency, rateToTry, fxDate: fxInput.fxDate, fxSource: fxInput.fxSource, lockedAt: fxInput.finalizedAt };
  const draft: Siparis = { ...order, isClosed: true, siparisDurumu: 'Tamamlandı', fxSnapshot, finalizedAt: fxInput.finalizedAt };
  const summary = computeOrderFinancialSummary(draft);
  return { ...draft, finalizedPayableAmount: summary.payable.netPayable, finalizedPayableTry: summary.payableTry };
}

export function buildOrderFinancialExportRow(
  order: Siparis,
  cariName: string,
  liveRates?: Partial<Record<NormalizedCurrency, number>>
): OrderFinancialExportRow {
  const s = computeOrderFinancialSummary(order, liveRates);
  return {
    orderNo: order.orderNo, cariName, currency: s.currency, isFinalized: s.isFinalized,
    orderedNetPayable: s.ordered.netPayable, deliveredNetPayable: s.delivered.netPayable,
    finalizedPayable: s.payable.netPayable, payableTry: s.payableTry,
    fxRate: s.fx.rateToTry, fxDate: s.fx.fxDate, fxSource: s.fx.fxSource
  };
}
