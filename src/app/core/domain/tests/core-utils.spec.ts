import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  getCleanOrderNotes,
  getElapsedDays,
  getNextCariOrderNo,
  getNextGeneralFasonNo,
  getNextGeneralOrderNo,
  getOrderTotalNetPayable,
  getOrderTotalWithVat
} from '../order-summary.utils';
import { computeEnrichedStocks } from '../stock-enrichment.utils';
import { parseShipmentCsvPreview } from '../../import-export/csv-shipment-parser.utils';
import { initWasmFromBytes, wasmDetectCsvDelimiter } from '../../wasm/wasm-engine';
import type { Cari, Siparis, SiparisKalem, StokKarti, SubcontractingWork } from '../../../models';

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
    orderNo: 'SIP-2026-0001',
    cariId: 'c-1',
    date: '2026-03-01',
    currency: '₺',
    vadeDays: 30,
    items: [makeItem()],
    ...overrides
  };
}

describe('Order Summary Utils', () => {
  it('computes order totals with VAT and net payable (open vs completed/closed)', () => {
    const item = makeItem({
      quantity: 10,
      price: 200,
      discountRate: 10,
      vatRate: 20,
      vatType: 'excluding',
      tevkifatRate: '5/10',
      deliveries: [{ id: 'd1', date: '2026-03-05', quantity: 5 }]
    });
    const openOrder = makeOrder({ items: [item] });
    assert.equal(getOrderTotalWithVat(openOrder), 2160);
    assert.equal(getOrderTotalNetPayable(openOrder), 1980);

    const completedOrder = makeOrder({ siparisDurumu: 'Tamamlandı', items: [item] });
    assert.equal(getOrderTotalWithVat(completedOrder), 1080);
    assert.equal(getOrderTotalNetPayable(completedOrder), 990);
  });

  it('cleans boilerplate markers and whitespace from order notes', () => {
    assert.equal(getCleanOrderNotes(null), '');
    assert.equal(getCleanOrderNotes(undefined), '');
    const raw =
      '[Onaylı Planlamadan] [Teklif Karşılaştırma] fiyat güncellendi. Talep listesinden oluşturuldu.\nNotlar:   Acil   sevkiyat  ';
    assert.equal(getCleanOrderNotes(raw), 'Acil sevkiyat');
  });

  it('generates sequential general order, cari order, and fason numbers', () => {
    const year = new Date().getFullYear();
    const cariler: Cari[] = [
      { id: 'c-1', name: 'Özen Civata Ltd.' },
      { id: 'c-2', name: 'AB' }
    ];
    const orders: Siparis[] = [
      makeOrder({ orderNo: `SIP-${year}-0007`, cariId: 'c-1', cariOrderNo: `SIP-ÖZE-${year}-0003` }),
      makeOrder({ id: 'ord-2', orderNo: 'OLD-0012', cariId: 'c-1', cariOrderNo: `SIP-ÖZE-${year}-0009` })
    ];

    assert.equal(getNextGeneralOrderNo(orders), `SIP-${year}-0013`);
    assert.equal(getNextGeneralOrderNo([]), `SIP-${year}-0001`);
    assert.equal(getNextCariOrderNo(cariler, orders, 'c-1'), `SIP-ÖZE-${year}-0010`);
    assert.equal(getNextCariOrderNo(cariler, orders, 'c-2'), `SIP-ABX-${year}-0001`);
    assert.equal(getNextCariOrderNo(cariler, orders, ''), `SIP-XXX-${year}-0001`);

    const works: SubcontractingWork[] = [
      {
        id: 'w1',
        fasonNo: `FSN-${year}-0004`,
        productName: 'Mil',
        productCode: 'ML-1',
        quantity: 20,
        subcontractorId: 'c-1',
        subcontractorName: 'Özen',
        sentDate: '2026-03-01',
        expectedDate: '2026-03-10',
        status: 'GÖNDERİLDİ'
      },
      {
        id: 'w2',
        fasonNo: 'FSN-LEGACY-0011',
        productName: 'Burç',
        productCode: 'BR-1',
        quantity: 5,
        subcontractorId: 'c-1',
        subcontractorName: 'Özen',
        sentDate: '2026-03-01',
        expectedDate: '2026-03-10',
        status: 'İŞLEMEDE'
      }
    ];
    assert.equal(getNextGeneralFasonNo(works), `FSN-${year}-0012`);
    assert.equal(getNextGeneralFasonNo([]), `FSN-${year}-0001`);
  });

  it('computes elapsed days for ISO, Turkish dot dates, future, and invalid inputs', () => {
    assert.equal(getElapsedDays(undefined), 0);
    assert.equal(getElapsedDays('not-a-date'), 0);

    const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
    const yyyy = fiveDaysAgo.getFullYear();
    const mm = String(fiveDaysAgo.getMonth() + 1).padStart(2, '0');
    const dd = String(fiveDaysAgo.getDate()).padStart(2, '0');
    assert.ok(getElapsedDays(`${yyyy}-${mm}-${dd}`) >= 4);
    assert.ok(getElapsedDays(`${dd}.${mm}.${yyyy} 09:30`) >= 4);

    const future = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const fStr = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
    assert.equal(getElapsedDays(fStr), 0);
  });
});

describe('Stock Enrichment Utils', () => {
  it('aggregates ordered/received quantities, latest delivery date, and critical flags', () => {
    const stocks: StokKarti[] = [
      { id: 's1', productCode: 'CLK-001', productName: 'Çelik Levha', unit: 'Adet', safetyStock: 10, initialQty: 8 },
      { id: 's2', productCode: 'VID-002', productName: 'Vida M6', unit: 'Adet', safetyStock: 5, initialQty: 25 }
    ];
    const orders: Siparis[] = [
      makeOrder({
        items: [
          makeItem({
            productCode: ' clk-001 ',
            productName: 'Farklı İsim',
            quantity: 20,
            deliveries: [
              { id: 'd1', date: '2026-03-02', quantity: 5 },
              { id: 'd2', date: '2026-03-10', quantity: 7 }
            ]
          }),
          makeItem({ id: 'it-2', productCode: '', productName: 'vida m6', quantity: 50, deliveries: [] })
        ]
      }),
      makeOrder({
        id: 'ord-cancelled',
        cancelled: true,
        items: [makeItem({ productCode: 'CLK-001', quantity: 999 })]
      })
    ];

    const enriched = computeEnrichedStocks(stocks, orders);
    assert.equal(enriched.length, 2);
    assert.equal(enriched[0].orderedQty, 20);
    assert.equal(enriched[0].receivedQty, 12);
    assert.equal(enriched[0].currentStock, 8);
    assert.equal(enriched[0].lastReceivedDate, '2026-03-10');
    assert.equal(enriched[0].isCritical, true);

    assert.equal(enriched[1].orderedQty, 50);
    assert.equal(enriched[1].receivedQty, 0);
    assert.equal(enriched[1].lastReceivedDate, undefined);
    assert.equal(enriched[1].isCritical, false);
  });
});

describe('CSV Shipment Parser & WASM Delimiter Detection', () => {
  const semiCsv = [
    'ID;Fatura Adresi;Sevkiyat Adresi;Kişi;Tarih;Tutar;Durum;Müşteri;Ödeme;Yönetici;Teslimat',
    '101;İstanbul;Ankara;Ali Yılmaz;2026-03-01 10:00;1500;Açık;Onaylı;Ödendi;34ABC01;Hazırlanıyor'
  ].join('\n');

  const commaCsv = [
    'ID,Fatura Adresi,Sevkiyat Adresi,Kişi,Tarih,Tutar,Durum,Müşteri,Ödeme,Yönetici,Teslimat',
    '202,İzmir,Berlin Germany,Ayşe Demir,2026-03-02 11:00,2500,Açık,Onaylı,Ödendi,35XYZ99,Sevk Edildi'
  ].join('\n');

  it('falls back to semicolon parsing when WASM is not yet loaded', () => {
    assert.equal(wasmDetectCsvDelimiter(semiCsv), null);
    const res = parseShipmentCsvPreview(semiCsv, []);
    assert.equal(res.parsedRecords.length, 1);
    assert.equal(res.parsedRecords[0].id, 'exp_101');
    assert.equal(res.parsedRecords[0].status, 'Hazırlanıyor');
    assert.equal(res.parsedRecords[0].isInternational, false);
  });

  it('detects semicolon, comma, and tab delimiters via Rust WASM and parses shipment CSVs', async () => {
    const loaded = await initWasmFromBytes(readFileSync(resolve('src/assets/wasm/siparis_engine.wasm')));
    assert.equal(loaded, true);

    assert.equal(wasmDetectCsvDelimiter(semiCsv), ';');
    assert.equal(wasmDetectCsvDelimiter(commaCsv), ',');
    assert.equal(wasmDetectCsvDelimiter('a\tb\tc\n1\t2\t3'), '\t');
    assert.equal(wasmDetectCsvDelimiter('"a,b,c";d;e\n"1,2,3";4;5'), ';');

    const semiRes = parseShipmentCsvPreview(semiCsv, []);
    assert.equal(semiRes.parsedRecords.length, 1);
    assert.equal(semiRes.parsedRecords[0].id, 'exp_101');

    const commaRes = parseShipmentCsvPreview(commaCsv, []);
    assert.equal(commaRes.parsedRecords.length, 1);
    assert.equal(commaRes.parsedRecords[0].id, 'exp_202');
    assert.equal(commaRes.parsedRecords[0].status, 'Sevk Edildi');
    assert.equal(commaRes.parsedRecords[0].isInternational, true);
  });
});
