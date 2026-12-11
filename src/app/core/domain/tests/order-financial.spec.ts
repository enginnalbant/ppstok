import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CURRENCY_RATES_TO_TRY, convertToTry, parseSafeNumber } from '../currency.utils';
import {
  getItemDiscountAmount,
  getItemDiscountedTotal,
  getItemNetPayable,
  getItemRawTotal,
  getItemReceivedQty,
  getItemRemainingQty,
  getItemTevkifatAmount,
  getItemTotalWithVat,
  getItemVatAmount,
  getItemVatBase,
  getOrderTotalWithVat
} from '../order-math.utils';
import {
  getOrderDueDate,
  getOrderDueDateStatus,
  getOrderPercentFulfillment,
  getOrderStatus,
  isOrderFullyDelivered
} from '../order-status.utils';
import type { Siparis, SiparisKalem } from '../../../models/order.models';

function makeItem(overrides: Partial<SiparisKalem> = {}): SiparisKalem {
  return {
    id: 'it-1',
    productName: 'Çelik Levha',
    productCode: 'CLK-001',
    quantity: 10,
    price: 100,
    vatRate: 20,
    vatType: 'excluding',
    discountRate: 0,
    tevkifatRate: 'none',
    deliveries: [],
    ...overrides
  };
}

function makeOrder(overrides: Partial<Siparis> = {}): Siparis {
  return {
    id: 'ord-1',
    orderNo: 'SIP-2026-001',
    cariId: 'c-1',
    date: '2026-03-01',
    currency: '₺',
    vadeDays: 30,
    items: [makeItem()],
    ...overrides
  };
}

describe('Currency & Number Parsing', () => {
  it('converts TRY, USD, EUR and falls back cleanly', () => {
    assert.equal(convertToTry(100, '₺'), 100);
    assert.equal(convertToTry(10, '$'), 10 * CURRENCY_RATES_TO_TRY['$']);
    assert.equal(convertToTry(10, '€'), 10 * CURRENCY_RATES_TO_TRY['€']);
    assert.equal(convertToTry(50, 'GBP'), 50);
  });

  it('parses standard, Turkish decimal, thousands-grouped, and invalid inputs', () => {
    assert.equal(parseSafeNumber(42.5), 42.5);
    assert.equal(parseSafeNumber('10,5'), 10.5);
    assert.equal(parseSafeNumber('1.250,50'), 1250.5);
    assert.equal(parseSafeNumber('2.500.000,75'), 2500000.75);
    assert.equal(parseSafeNumber('abc', -1), -1);
    assert.equal(parseSafeNumber(Number.NaN, 5), 5);
  });
});

describe('Order Item Financial Math', () => {
  it('computes KDV Hariç + discount + 5/10 tevkifat accurately', () => {
    const item = makeItem({
      quantity: 10,
      price: 200,
      discountRate: 10,
      vatType: 'excluding',
      vatRate: 20,
      tevkifatRate: '5/10'
    });
    assert.equal(getItemRawTotal(item), 2000);
    assert.equal(getItemDiscountAmount(item), 200);
    assert.equal(getItemDiscountedTotal(item), 1800);
    assert.equal(getItemVatBase(item), 1800);
    assert.equal(getItemVatAmount(item), 360);
    assert.equal(getItemTevkifatAmount(item), 180);
    assert.equal(getItemTotalWithVat(item), 2160);
    assert.equal(getItemNetPayable(item), 1980);
  });

  it('computes KDV Dahil + 9/10 tevkifat and guards invalid fractions', () => {
    const item = makeItem({
      quantity: 1,
      price: 1200,
      vatType: 'including',
      vatRate: 20,
      tevkifatRate: '9/10'
    });
    assert.ok(Math.abs(getItemVatBase(item) - 1000) < 0.001);
    assert.ok(Math.abs(getItemNetPayable(item) - 1020) < 0.001);
    assert.equal(getItemTevkifatAmount(makeItem({ tevkifatRate: '5/0' })), 0);
  });
});

describe('Order Status, Fulfillment & Due Date', () => {
  it('prevents over-delivery on line 1 from masking shortage on line 2', () => {
    const order = makeOrder({
      items: [
        makeItem({ id: '1', quantity: 10, deliveries: [{ id: 'd1', date: '2026-03-02', quantity: 20 }] }),
        makeItem({ id: '2', quantity: 10, deliveries: [] })
      ]
    });
    assert.equal(getItemReceivedQty(order.items[0]), 20);
    assert.equal(getItemRemainingQty(order.items[0]), 0);
    assert.equal(getOrderStatus(order), 'Kısmi Teslim');
    assert.equal(isOrderFullyDelivered(order), false);
    assert.equal(getOrderPercentFulfillment(order), 50);
  });

  it('computes due date status and closed order received-qty totals safely', () => {
    const ref = new Date('2026-03-31T10:00:00Z');
    assert.equal(getOrderDueDate(makeOrder({ date: '2026-03-01', vadeDays: 30 })), '2026-03-31');
    assert.equal(getOrderDueDateStatus(makeOrder({ date: '2026-03-01', vadeDays: 30 }), ref).type, 'today');
    assert.equal(getOrderDueDateStatus(makeOrder({ date: '2026-02-01', vadeDays: 10 }), ref).type, 'late');
    assert.deepEqual(getOrderDueDateStatus(makeOrder({ date: 'bad', vadeDays: 30 }), ref), {
      text: '-',
      type: 'normal'
    });

    const closed = makeOrder({
      isClosed: true,
      items: [makeItem({ quantity: 10, price: 100, vatRate: 20, deliveries: [{ id: 'd1', date: '2026-03-02', quantity: 4 }] })]
    });
    assert.equal(getOrderTotalWithVat(closed), 480);
  });
});
