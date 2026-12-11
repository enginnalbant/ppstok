import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Cari } from '../../../models';
import type { CariActivityItem } from './cari-activities.utils';
import type { CariStatement } from './cari-statements.utils';
import {
  buildCariBalanceExportCsv,
  buildCarilerAlertCards,
  buildCariMovementsExportCsv,
  buildCariSparklinePath,
  filterCarilerByQuickTab,
  filterStatementsByRisk,
  getCariActivityPillClass
} from './cari-view-helpers.utils';

const sampleCariler: Cari[] = [
  { id: 'c1', name: 'Alfa Metal A.Ş.', phone: '0212 555 0101', taxNo: '1234567890' },
  { id: 'c2', name: 'Beta Plastik Ltd.', phone: '', taxNo: '' }
];

const sampleStatements: CariStatement[] = [
  {
    ...sampleCariler[0], movements: [], totalBalance: 75000, overdueAmount: 15000,
    allOrders: [], openOrders: [], subworks: [], dueCount: 2,
    nextDueInfo: { dueDate: '2026-12-20', amount: 15000, currency: '₺', avgPaymentDays: 30 },
    mutabakatRecord: null, lastActivity: '2026-12-08'
  },
  {
    ...sampleCariler[1], movements: [], totalBalance: 0, overdueAmount: 0,
    allOrders: [], openOrders: [], subworks: [], dueCount: 0,
    nextDueInfo: { dueDate: '', amount: 0, currency: '₺', avgPaymentDays: 0 },
    mutabakatRecord: null, lastActivity: null
  }
];

describe('cari-view-helpers.utils', () => {
  it('builds valid smooth sparkline SVG paths for flat and varying series', () => {
    const flat = buildCariSparklinePath([0, 0, 0]);
    assert.ok(flat.startsWith('M 0 12'));
    const varying = buildCariSparklinePath([10, 40, 20, 80]);
    assert.ok(varying.startsWith('M 0'));
    assert.ok(varying.includes('C '));
  });

  it('builds alert cards and filters Cariler & statements by quick tabs and risk levels', () => {
    const alerts = buildCarilerAlertCards(sampleCariler, sampleStatements);
    assert.ok(alerts.some(a => a.kind === 'overdue' && a.cariId === 'c1'));
    assert.ok(alerts.some(a => a.kind === 'risky' && a.cariId === 'c1'));
    assert.ok(alerts.some(a => a.kind === 'missing' && a.cariId === 'c2'));

    assert.equal(filterCarilerByQuickTab(sampleCariler, sampleStatements, 'overdue').length, 1);
    assert.equal(filterCarilerByQuickTab(sampleCariler, sampleStatements, 'missingInfo').length, 1);
    assert.equal(filterStatementsByRisk(sampleStatements, 'risky').length, 1);
    assert.equal(filterStatementsByRisk(sampleStatements, 'safe').length, 1);
  });

  it('returns activity pill classes and UTF-8 BOM CSV exports', () => {
    assert.ok(getCariActivityPillClass('ÖDEME').includes('emerald'));
    assert.ok(getCariActivityPillClass('İADE').includes('rose'));

    const balCsv = buildCariBalanceExportCsv(sampleStatements);
    assert.ok(balCsv.startsWith('\uFEFF'));
    assert.ok(balCsv.includes('Alfa Metal A.Ş.'));
    assert.ok(balCsv.includes('Riskli'));

    const acts: CariActivityItem[] = [{
      id: 'm1', date: '2026-12-09', dueDate: '2026-12-20', type: 'ALIŞ FATURASI',
      cariId: 'c1', documentNo: 'FAT-01', description: 'Alım', debit: 0, credit: 5000,
      currency: '₺', isOrder: false, quantity: 0, runningBalance: 5000
    }];
    const movCsv = buildCariMovementsExportCsv(acts, new Map([['c1', 'Alfa Metal A.Ş.']]));
    assert.ok(movCsv.includes('FAT-01'));
    assert.ok(movCsv.includes('Alfa Metal A.Ş.'));
  });
});
