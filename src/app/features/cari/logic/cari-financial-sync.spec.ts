import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Cari, Siparis } from '../../../models';
import {
  computeOrderFinancialSummary,
  finalizeOrderFinancials
} from '../../../core/domain/financial-document.utils';
import { computeCariStatements } from './cari-statements.utils';

describe('C1 Cari Statement Parity with Finalized Payable & Locked FX', () => {
  it('credits finalized net payable (after tevkifat) at locked FX rate into cari statement balance', () => {
    const cariler: Cari[] = [{ id: 'c-1', name: 'Aksa Metal A.Ş.' }];
    const baseOrder: Siparis = {
      id: 'ord-fin-1',
      orderNo: 'SIP-2026-0999',
      cariId: 'c-1',
      date: '2026-04-10',
      currency: 'USD' as Siparis['currency'],
      vadeDays: 30,
      items: [
        {
          id: 'i-1',
          productCode: 'STL-1',
          productName: 'Çelik Profil',
          quantity: 10,
          price: 100,
          discountRate: 10,
          vatRate: 20,
          vatType: 'excluding',
          tevkifatRate: '5/10',
          deliveries: [{ id: 'd-1', date: '2026-04-12', quantity: 10 }]
        }
      ]
    };

    const finalized = finalizeOrderFinancials(baseOrder, {
      rateToTry: 35.5,
      fxDate: '2026-04-12',
      fxSource: 'TCMB_EF_SATIS',
      finalizedAt: '2026-04-12T12:00:00Z'
    });

    const summary = computeOrderFinancialSummary(finalized, { USD: 99 });
    const statements = computeCariStatements(cariler, [], [finalized], [], [], '2026-04-15');

    // Ordered=10*100=1000, -10% disc=900, +20% VAT=180, -5/10 tevkifat=90 -> netPayable=990 USD * 35.5 = 35145 TRY
    assert.equal(summary.payable.netPayable, 990);
    assert.equal(summary.payableTry, 35145);
    assert.equal(statements[0].totalBalance, summary.payableTry);
  });
});
