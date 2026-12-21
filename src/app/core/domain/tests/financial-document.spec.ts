import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Siparis, SiparisKalem } from '../../../models/order.models';
import { UnsupportedCurrencyError } from '../currency.utils';
import { DomainError } from '../domain-errors.utils';
import {
  buildOrderFinancialExportRow,
  computeLineFinancials,
  computeOrderFinancialSummary,
  finalizeOrderFinancials,
  roundKurus
} from '../financial-document.utils';
import {
  getOrderTotalNetPayable,
  getOrderTotalTevkifat,
  getOrderTotalVat,
  getOrderTotalWithVat
} from '../order-summary.utils';
import { buildSiparisDetailPdfData } from '../../pdf/order-detail-pdf.utils';
import { buildPendingOrderRows, calcPendingItemTotals } from '../../pdf/pending-orders-pdf-rows.utils';

function makeItem(overrides: Partial<SiparisKalem> = {}): SiparisKalem {
  return {
    id: 'it-1',
    productCode: 'CLK-100',
    productName: 'Paslanmaz Boru',
    quantity: 10,
    price: 125.55,
    discountRate: 10,
    vatRate: 20,
    vatType: 'excluding',
    tevkifatRate: '7/10',
    deliveries: [],
    ...overrides
  };
}

function makeOrder(overrides: Partial<Siparis> = {}): Siparis {
  return {
    id: 'ord-c1',
    orderNo: 'SIP-2026-0101',
    cariId: 'c-1',
    date: '2026-04-10',
    currency: '$',
    vadeDays: 30,
    items: [makeItem()],
    ...overrides
  };
}

describe('C1 Financial Precision, VAT/Discount/Tevkifat & Rounding', () => {
  it('applies commercial kurus rounding and keeps KDV dahil base + vat exact to the kurus', () => {
    assert.equal(roundKurus(0.1 + 0.2), 0.3);
    assert.equal(roundKurus(10.005), 10.01);
    assert.equal(roundKurus(-0), 0);

    const kdvDahil = computeLineFinancials(
      makeItem({ quantity: 3, price: 33.33, discountRate: 5, vatRate: 20, vatType: 'including', tevkifatRate: '9/10' })
    );
    assert.equal(kdvDahil.rawTotal, 99.99);
    assert.equal(kdvDahil.discountAmount, 5);
    assert.equal(kdvDahil.discountedTotal, 94.99);
    assert.equal(roundKurus(kdvDahil.vatBase + kdvDahil.vatAmount), kdvDahil.discountedTotal);
    assert.equal(kdvDahil.totalWithVat, kdvDahil.discountedTotal);
    assert.equal(kdvDahil.netPayable, roundKurus(kdvDahil.totalWithVat - kdvDahil.tevkifatAmount));

    const badTev = computeLineFinancials(makeItem({ tevkifatRate: '12/10' }));
    assert.equal(badTev.tevkifatAmount, 0);
  });
});

describe('C1 Ordered vs Delivered vs Finalized Payable & FX Lock', () => {
  it('separates ordered, delivered, and finalized payable amounts and locks FX against later rate changes', () => {
    const partialOrder = makeOrder({
      currency: 'USD' as Siparis['currency'],
      items: [
        makeItem({
          quantity: 10,
          price: 100,
          discountRate: 10,
          vatRate: 20,
          vatType: 'excluding',
          tevkifatRate: '5/10',
          deliveries: [{ id: 'd1', date: '2026-04-12', quantity: 4 }]
        })
      ]
    });

    const openSummary = computeOrderFinancialSummary(partialOrder, { USD: 35 });
    assert.equal(openSummary.currency, 'USD');
    assert.equal(openSummary.isFinalized, false);
    assert.equal(openSummary.ordered.netPayable, 990);
    assert.equal(openSummary.delivered.netPayable, 396);
    assert.equal(openSummary.payable.netPayable, 990);
    assert.equal(openSummary.payableTry, 34650);

    const finalized = finalizeOrderFinancials(partialOrder, {
      rateToTry: 36.25,
      fxDate: '2026-04-15',
      fxSource: 'TCMB_EF_SATIS',
      finalizedAt: '2026-04-15T14:30:00Z'
    });
    assert.equal(finalized.finalizedPayableAmount, 396);
    assert.equal(finalized.finalizedPayableTry, 14355);

    const afterRateSpike = computeOrderFinancialSummary(finalized, { USD: 99.99 });
    assert.equal(afterRateSpike.isFinalized, true);
    assert.equal(afterRateSpike.fx.locked, true);
    assert.equal(afterRateSpike.fx.rateToTry, 36.25);
    assert.equal(afterRateSpike.fx.fxDate, '2026-04-15');
    assert.equal(afterRateSpike.fx.fxSource, 'TCMB_EF_SATIS');
    assert.equal(afterRateSpike.ordered.netPayable, 990);
    assert.equal(afterRateSpike.delivered.netPayable, 396);
    assert.equal(afterRateSpike.payable.netPayable, 396);
    assert.equal(afterRateSpike.payableTry, 14355);

    assert.throws(
      () =>
        finalizeOrderFinancials(finalized, {
          rateToTry: 42,
          fxDate: '2026-05-01',
          fxSource: 'MANUAL',
          finalizedAt: '2026-05-01T10:00:00Z'
        }),
      (err: unknown) => err instanceof DomainError && err.code === 'VALIDATION_ERROR'
    );

    assert.throws(
      () => computeOrderFinancialSummary(makeOrder({ currency: 'GBP' as Siparis['currency'] })),
      UnsupportedCurrencyError
    );
  });

  it('produces identical approved totals across screen summary, detail PDF, pending PDF, and Excel export row', () => {
    const order = makeOrder({
      currency: '€',
      items: [
        makeItem({ id: 'a', quantity: 7, price: 42.35, discountRate: 5, vatRate: 20, tevkifatRate: '7/10' }),
        makeItem({ id: 'b', quantity: 3, price: 118.4, discountRate: 0, vatRate: 10, vatType: 'including', tevkifatRate: 'none' })
      ]
    });

    const summary = computeOrderFinancialSummary(order);
    const pdfDetail = buildSiparisDetailPdfData(order, 'Test Tedarikçi');
    const exportRow = buildOrderFinancialExportRow(order, 'Test Tedarikçi');
    const pendingPdf = buildPendingOrderRows(
      { orders: [order], getCariName: () => 'Test Tedarikçi', getCleanOrderNotes: () => '' },
      true
    );

    assert.equal(getOrderTotalNetPayable(order), summary.payable.netPayable);
    assert.equal(getOrderTotalVat(order), summary.payable.vatTotal);
    assert.equal(getOrderTotalTevkifat(order), summary.payable.tevkifatTotal);
    assert.equal(getOrderTotalWithVat(order), summary.payable.totalWithVat);

    assert.equal(pdfDetail.netTotal, summary.payable.netPayable);
    assert.equal(pdfDetail.vatTotal, summary.payable.vatTotal);
    assert.equal(pdfDetail.tevkifatTotal, summary.payable.tevkifatTotal);
    assert.equal(pdfDetail.grossTotal, summary.payable.vatBaseTotal);

    assert.equal(exportRow.orderedNetPayable, summary.ordered.netPayable);
    assert.equal(exportRow.deliveredNetPayable, summary.delivered.netPayable);
    assert.equal(exportRow.finalizedPayable, summary.payable.netPayable);
    assert.equal(exportRow.payableTry, summary.payableTry);

    const pendingItemSum = roundKurus(
      order.items.reduce((s, it) => s + calcPendingItemTotals(it, it.quantity).netTotal, 0)
    );
    assert.equal(pendingItemSum, summary.ordered.netPayable);
    const netSummaryRow = pendingPdf.rawRows.find(r => r[3].includes('SİPARİŞ NET TOPLAMI'));
    assert.ok(netSummaryRow);
    assert.ok(
      netSummaryRow[10].includes(
        summary.ordered.netPayable.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      )
    );
  });
});
