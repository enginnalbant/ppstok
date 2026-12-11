import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeShellAlertSummary,
  filterShellCommands,
  formatLiveClockParts,
  resolveActiveQuickNavId,
  resolveShellPageMeta
} from './shell-nav.utils.ts';

describe('shell-nav.utils', () => {
  it('resolves page metadata for main tabs and islerim sub-tabs', () => {
    assert.equal(resolveShellPageMeta('dashboard').title, 'Kontrol İstasyonu');
    assert.equal(resolveShellPageMeta('cariler').title, 'Cari Listesi');
    assert.equal(resolveShellPageMeta('islerim', 'planlama').title, 'Notlar & Hatırlatıcılar');
    assert.equal(resolveShellPageMeta('islerim', 'sevkiyatlar').title, 'Sevkiyatlar');
  });

  it('resolves active quick nav pill id from activeTab and inventory sub-view', () => {
    assert.equal(resolveActiveQuickNavId('dashboard', 'overview'), 'dashboard');
    assert.equal(resolveActiveQuickNavId('stoklar', 'overview'), 'overview');
    assert.equal(resolveActiveQuickNavId('stoklar', 'products'), 'products');
    assert.equal(resolveActiveQuickNavId('stoklar', 'receipts'), 'receipts');
    assert.equal(resolveActiveQuickNavId('stok_analiz', 'overview'), 'analysis');
    assert.equal(resolveActiveQuickNavId('stok_sihirbazi', 'overview'), 'wizard');
    assert.equal(resolveActiveQuickNavId('cariler', 'overview'), null);
  });

  it('filters commands across navigation items, stocks, and cariler', () => {
    const res = filterShellCommands(
      'mutabakat',
      [{ id: 's1', productCode: 'KGT-01', productName: 'Kuşe Kağıt', unit: 'Adet', initialQty: 10, minStock: 5 } as any],
      [{ id: 'c1', name: 'Anadolu Ambalaj', taxNo: '1234567890' } as any],
      []
    );
    assert.ok(res.some(r => r.tab === 'mutabakat'));

    const entityRes = filterShellCommands(
      'Anadolu',
      [],
      [{ id: 'c1', name: 'Anadolu Ambalaj', taxNo: '1234567890' } as any],
      []
    );
    assert.ok(entityRes.some(r => r.category === 'Cari Hesap' && r.label === 'Anadolu Ambalaj'));
  });

  it('formats live clock parts cleanly in Turkish', () => {
    const parts = formatLiveClockParts(new Date(2026, 11, 10, 16, 1, 34));
    assert.equal(parts.hm, '16:01');
    assert.equal(parts.sec, ':34');
    assert.equal(parts.dateLabel, '10 Ara 2026, Perşembe');
  });

  it('computes real pending requisition, reminder, and critical alert counts', () => {
    const summary = computeShellAlertSummary(
      [{ id: 'r1', status: 'Beklemede' } as any, { id: 'r2', status: 'Sipariş Geçildi' } as any],
      [{ id: 'm1', status: 'Active' } as any, { id: 'm2', status: 'Completed' } as any],
      [{ id: 's1', productCode: 'ST-1', productName: 'Boya', initialQty: 2, unit: 'Kg' } as any],
      [{ id: 'cm1', direction: 'A', dueDate: '2026-11-01', amount: 15000, documentNo: 'FT-1' } as any],
      '2026-12-10'
    );
    assert.equal(summary.pendingRequisitions, 1);
    assert.equal(summary.activeReminders, 1);
    assert.equal(summary.criticalAlerts, 2);
    assert.equal(summary.alerts.length, 2);
  });
});
