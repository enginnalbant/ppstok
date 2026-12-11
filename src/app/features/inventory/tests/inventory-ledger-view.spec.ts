import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { JobShipment, StokHareketi, StokKarti } from '../../../models';
import {
  buildMovementsExportCsv,
  buildMovementsReminders,
  buildProductsReminders,
  computeDatePresetRange
} from '../engines/inventory-ledger-view.utils';
import type { DiscrepancyReport } from '../engines/ledger-engine.utils';
import type { PartStockSummary } from '../engines/stock-engine.utils';

describe('inventory-ledger-view utils', () => {
  it('builds products reminders with real part units and recent movements', () => {
    const parts: StokKarti[] = [
      { id: 'p1', productCode: 'PP100', productName: 'Sac 5mm', unit: 'Kg', safetyStock: 50, initialQty: 0 },
      { id: 'p2', productCode: 'PP200', productName: 'Civata', unit: 'Adet', safetyStock: 20, initialQty: 5 }
    ];
    const summaries: PartStockSummary[] = [
      { partId: 'p1', productCode: 'PP100', productName: 'Sac 5mm', onHand: 0, reserved: 0, available: 0, incoming: 0, safetyStock: 50, health: 'out' },
      { partId: 'p2', productCode: 'PP200', productName: 'Civata', onHand: 5, reserved: 0, available: 5, incoming: 0, safetyStock: 20, health: 'critical' }
    ];
    const movements: StokHareketi[] = [
      { id: 'm1', date: '2026-12-10', fisNo: 'STK-HRK-2026-0001', type: 'Giriş', productCode: 'PP200', productName: 'Civata', quantity: 5, unit: 'Adet', location: 'Merkez', personel: 'Ali' }
    ];

    const reminders = buildProductsReminders(summaries, parts, movements);
    assert.equal(reminders.length, 3);
    assert.equal(reminders[0].kind, 'out');
    assert.equal(reminders[0].actionLabel, '+ Sipariş Planla');
    assert.ok(reminders[0].subtitle.includes('Kg'));
    assert.equal(reminders[1].kind, 'critical');
    assert.equal(reminders[1].actionLabel, '+ Hızlı Fiş');
    assert.equal(reminders[2].kind, 'movement');
  });

  it('builds movements reminders from discrepancies, delayed shipments, and receipts', () => {
    const discrepancies: DiscrepancyReport[] = [
      { productCode: 'PP300', productName: 'Rulman', adjustmentCount: 3, netAdjustmentDelta: -4, lastTimestamp: '2026-12-09T10:00:00Z' }
    ];
    const oldDate = new Date(Date.now() - 16 * 86400000).toISOString().slice(0, 10);
    const shipments: JobShipment[] = [
      {
        id: 's1', trackingNo: 'TRK-101', carrierName: 'Atlas Lojistik', driverName: 'Mehmet', driverPhone: '0500',
        plateNo: '34AA100', origin: 'İstanbul', destination: 'Bursa', cargoDetails: 'Boru 10 Mt',
        estimatedDeliveryDate: oldDate, createdAt: oldDate, status: 'Yolda'
      }
    ];
    const movements: StokHareketi[] = [
      { id: 'm2', date: '2026-12-10', fisNo: 'STK-SAYIM-1', type: 'Düzeltme', productCode: 'PP300', productName: 'Rulman', quantity: 2, location: 'Ana Depo', personel: 'Depo' }
    ];

    const reminders = buildMovementsReminders(discrepancies, shipments, movements);
    assert.equal(reminders.length, 3);
    assert.equal(reminders[0].kind, 'discrepancy');
    assert.equal(reminders[1].kind, 'shipment');
    assert.equal(reminders[1].badgeTone, 'rose');
    assert.equal(reminders[2].kind, 'receipt');
  });

  it('computes deterministic date preset ranges', () => {
    assert.deepEqual(computeDatePresetRange('all', '2026-12-10'), { from: '', to: '' });
    assert.deepEqual(computeDatePresetRange('today', '2026-12-10'), { from: '2026-12-10', to: '2026-12-10' });
    assert.deepEqual(computeDatePresetRange('7d', '2026-12-10'), { from: '2026-12-04', to: '2026-12-10' });
    assert.deepEqual(computeDatePresetRange('30d', '2026-12-10'), { from: '2026-11-11', to: '2026-12-10' });
  });

  it('exports movements to UTF-8 BOM semicolon CSV', () => {
    const csv = buildMovementsExportCsv([
      {
        id: 'm1', date: '2026-12-10', fisNo: 'STK-1', type: 'Giriş', productCode: 'P-1', productName: 'Ürün "A"',
        quantity: 12, unit: 'Adet', previousQty: 0, resultingQty: 12, location: 'Depo', personel: 'Can', notes: 'Test'
      }
    ]);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes('"Ürün ""A"""'));
    assert.ok(csv.includes('"STK-1"'));
  });
});
