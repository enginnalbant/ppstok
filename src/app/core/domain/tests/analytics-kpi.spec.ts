import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CURRENCY_RATES_TO_TRY } from '../currency.utils';
import { computeStockConsumptionTrend, computeStockReportSummary } from '../stock-analytics.utils';
import { computeVendorKpis, getNextUpcomingDueMovement } from '../vendor-kpi.utils';
import type { Cari, CariMovement } from '../../../models/cari.models';
import type { StokHareketi, StokKarti } from '../../../models/inventory.models';
import type { Siparis } from '../../../models/order.models';

describe('Stock Reporting & Consumption Forecasting', () => {
  const stocks: StokKarti[] = [
    { id: 's1', productCode: 'ST-01', productName: 'Sac 2mm', unit: 'Kg', category: 'Metal', initialQty: 100, purchasePrice: 50, safetyStock: 20 },
    { id: 's2', productCode: 'ST-02', productName: 'Cıvata M8', unit: 'Adet', category: 'Hırdavat', initialQty: 500, purchasePrice: 2, safetyStock: 100 },
    { id: 's3', productCode: 'ST-03', productName: 'Atıl Parça', unit: 'Adet', category: 'Metal', initialQty: 30, purchasePrice: 10, safetyStock: 5 }
  ];

  const movements: StokHareketi[] = [
    { id: 'm1', fisNo: 'F1', location: 'Ana Depo', personel: 'Ali', productCode: 'ST-01', productName: 'Sac 2mm', type: 'Çıkış', quantity: 40, date: '2026-03-10' },
    { id: 'm2', fisNo: 'F2', location: 'Ana Depo', personel: 'Ali', productCode: 'ST-01', productName: 'Sac 2mm', type: 'Fire/Hurda', quantity: 10, date: '2026-02-15' },
    { id: 'm3', fisNo: 'F3', location: 'Ana Depo', personel: 'Ali', productCode: 'ST-02', productName: 'Cıvata M8', type: 'Çıkış', quantity: 120, date: '2026-01-12' },
    { id: 'm4', fisNo: 'F4', location: 'Ana Depo', personel: 'Ali', productCode: 'ST-01', productName: 'Sac 2mm', type: 'Giriş', quantity: 200, date: '2026-03-01' }
  ];

  it('computes inventory value, dead stock count, top valued and top consumed', () => {
    const ref = new Date('2026-03-20T00:00:00Z');
    const summary30 = computeStockReportSummary(stocks, movements, 30, ref);
    assert.equal(summary30.totalInventoryValue, 6300);
    assert.equal(summary30.deadStockCount, 2);
    assert.equal(summary30.topValuedStocks[0].productCode, 'ST-01');
    assert.equal(summary30.topConsumedStocks[0].consumedQty, 40);

    const summaryAll = computeStockReportSummary(stocks, movements, 0, ref);
    assert.equal(summaryAll.deadStockCount, 1);
    assert.equal(summaryAll.topConsumedStocks[0].productCode, 'ST-02');
  });

  it('computes 6-month trend (3 actual + 3 forecast) with category filter', () => {
    const ref = new Date('2026-03-20T00:00:00Z');
    const metalTrend = computeStockConsumptionTrend(stocks, movements, 'Metal', ref);
    assert.equal(metalTrend.length, 6);
    assert.equal(metalTrend[0].quantity, 0);
    assert.equal(metalTrend[1].quantity, 10);
    assert.equal(metalTrend[2].quantity, 40);
    assert.ok(metalTrend[3].quantity > 0);
  });
});

describe('Vendor KPI & Upcoming Due Analysis', () => {
  it('converts multi-currency spend to TRY, applies discounts, and computes OTIF/delay', () => {
    const caris: Cari[] = [
      { id: 'c1', name: 'Global Steel', taxNo: '1111111111' },
      { id: 'c2', name: 'Geciken Tedarikçi', taxNo: '2222222222' }
    ];
    const orders: Siparis[] = [
      {
        id: 'o1',
        orderNo: 'SIP-1',
        cariId: 'c1',
        currency: '$',
        date: '2026-03-01',
        vadeDays: 10,
        items: [
          {
            id: 'i1',
            productCode: 'P1',
            productName: 'Steel',
            quantity: 10,
            price: 100,
            vatRate: 20,
            discountRate: 10,
            deliveries: [{ id: 'd1', date: '2026-03-08', quantity: 10 }]
          }
        ]
      },
      {
        id: 'o2',
        orderNo: 'SIP-2',
        cariId: 'c2',
        currency: '₺',
        date: '2026-03-01',
        vadeDays: 10,
        items: [
          {
            id: 'i2',
            productCode: 'P2',
            productName: 'Bolt',
            quantity: 10,
            price: 100,
            vatRate: 20,
            deliveries: [{ id: 'd2', date: '2026-03-21', quantity: 5 }]
          }
        ]
      }
    ];

    const kpis = computeVendorKpis(caris, orders);
    const c1 = kpis.find(k => k.cariId === 'c1')!;
    const c2 = kpis.find(k => k.cariId === 'c2')!;

    assert.equal(c1.totalSpend, 900 * CURRENCY_RATES_TO_TRY['$']);
    assert.equal(c1.otifScore, 100);
    assert.equal(c1.grade, 'A');
    assert.equal(c2.otifScore, 0);
    assert.equal(c2.avgDelay, 10);
    assert.equal(c2.grade, 'D');
  });

  it('selects nearest upcoming due date and computes average payment days', () => {
    const ref = new Date('2026-03-15T00:00:00Z');
    const movements: CariMovement[] = [
      { id: '1', cariId: 'c1', date: '2026-03-01', dueDate: '2026-03-31', type: 'ALIŞ FATURASI', documentNo: 'F1', description: '', amount: 5000, currency: '₺', direction: 'A' },
      { id: '2', cariId: 'c1', date: '2026-03-05', dueDate: '2026-03-25', type: 'ALIŞ FATURASI', documentNo: 'F2', description: '', amount: 2500, currency: '₺', direction: 'A' }
    ];
    const res = getNextUpcomingDueMovement(movements, ref);
    assert.equal(res.dueDate, '2026-03-25');
    assert.equal(res.amount, 2500);
    assert.equal(res.avgPaymentDays, 25);
  });
});
