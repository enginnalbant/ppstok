import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildSparklinePath,
  computeCategoryShareRows,
  computeMonthlyDeltaPercent
} from '../logic/dashboard-analytics-view.utils';
import {
  buildDashboardReminders,
  buildLiveOperationsFeed,
  filterDashboardShortcuts
} from '../logic/dashboard-view.utils';
import { DASHBOARD_SHORTCUTS } from '../logic/dashboard-shortcut-catalog';

describe('dashboard-view.utils', () => {
  it('filters shortcuts by category tab and Turkish search query', () => {
    const all = filterDashboardShortcuts(DASHBOARD_SHORTCUTS, 'all', '');
    assert.equal(all.length, 20);

    const stokOnly = filterDashboardShortcuts(DASHBOARD_SHORTCUTS, 'stok', '');
    assert.equal(stokOnly.length, 5);
    assert.ok(stokOnly.every(s => s.group === 'stok'));

    const search = filterDashboardShortcuts(DASHBOARD_SHORTCUTS, 'all', 'fason');
    assert.equal(search.length, 1);
    assert.equal(search[0].id, 'new_fason');
  });

  it('builds sorted reminder cards and filters critical vs shipment/fason', () => {
    const shipments = [
      {
        shipment: { id: 's1', trackingNo: 'SV-100', carrierName: 'Aras', date: '2026-01-01', status: 'Yolda' } as never,
        diffDays: 9
      },
      {
        shipment: { id: 's2', trackingNo: 'SV-200', carrierName: 'Yurtici', date: '2025-12-01', status: 'Yolda' } as never,
        diffDays: 22
      }
    ];
    const fason = [
      {
        work: { id: 'f1', productName: 'Boru Kaynak', status: 'ATÖLYEDE', sentDate: '2026-01-01' } as never,
        diffDays: 15
      }
    ];

    const all = buildDashboardReminders(shipments, fason, 'all');
    assert.equal(all.length, 3);
    assert.equal(all[0].diffDays, 22);
    assert.equal(all[0].isCritical, true);

    const critical = buildDashboardReminders(shipments, fason, 'critical');
    assert.equal(critical.length, 2);

    const fasonOnly = buildDashboardReminders(shipments, fason, 'fason');
    assert.equal(fasonOnly.length, 1);
    assert.equal(fasonOnly[0].kind, 'fason');
  });

  it('merges live operational stream and computes category percentages & sparklines', () => {
    const feed = buildLiveOperationsFeed(
      [{ id: 'o1', orderNo: 'SIP-01', cariId: 'c1', currency: '₺', date: '2026-12-09', items: [] } as never],
      [{ id: 'st1', productName: '5MM SAC', productCode: 'SAC-5', currentStock: 0, safetyStock: 10, unit: 'Ad' } as never],
      [{ id: 'm1', productName: 'Manometre', type: 'Giriş', quantity: 5, date: '2026-12-08', personel: 'Ali' } as never],
      [],
      () => 'Tedarikçi A',
      'all',
      'manometre'
    );
    assert.equal(feed.length, 1);
    assert.equal(feed[0].kind, 'hareket');

    assert.equal(computeMonthlyDeltaPercent([{ month: 'Kas', total: 100 }, { month: 'Ara', total: 125 }]), 25);
    assert.equal(computeMonthlyDeltaPercent([{ month: 'Ara', total: 0 }]), 0);

    const path = buildSparklinePath([10, 20, 15, 30]);
    assert.ok(path.startsWith('M0,'));
    assert.ok(path.includes('L84,'));

    const shares = computeCategoryShareRows([
      { name: 'Hammadde', value: 60 },
      { name: 'Mamul', value: 40 }
    ]);
    assert.equal(shares[0].percent, 60);
    assert.equal(shares[1].percent, 40);
  });
});
