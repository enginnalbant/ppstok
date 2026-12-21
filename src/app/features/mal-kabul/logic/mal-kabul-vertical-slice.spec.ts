import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { DomainError } from '../../../core/domain/domain-errors.utils';
import {
  InMemoryAtomicStockStore,
  TEST_NOW_ISO,
  TEST_SCOPE_ID,
  makeSyntheticPart
} from '../../../core/domain/tests/stock-command-harness.utils';
import type { Cari, Siparis, SiparisKalem, SubcontractingWork } from '../../../models';
import {
  buildFasonReceivePlan,
  buildSerbestReceivePlan,
  buildSiparisReceivePlan
} from './mal-kabul-command.utils';

function walkTs(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walkTs(full, out);
    else if (full.endsWith('.ts')) out.push(full);
  }
  return out;
}

describe('Paket B2 Mal Kabul Vertical Slice (Siparişli / Fason / Serbest)', () => {
  it('routes siparişli mal kabul through ReceiveStock with atomic siparisler op and idempotency', () => {
    const part = makeSyntheticPart('part_sip_1', 'SYN-100', 10);
    const store = new InMemoryAtomicStockStore([part]);
    const item: SiparisKalem = {
      id: 'item_1', productCode: 'SYN-100', productName: part.productName,
      quantity: 20, unitPrice: 150, deliveries: []
    };
    const order: Siparis = {
      id: 'ord_1', cariId: 'cari_1', date: '2026-12-18', orderNo: 'SIP-2026-01',
      items: [item], currency: '₺', siparisDurumu: 'Açık', cancelled: false
    };

    const plan = buildSiparisReceivePlan({
      order, item, qty: 20, date: '2026-12-18', notes: 'Tam teslimat',
      stokKartlari: [part], warehouseId: 'wh_main', locationId: 'loc_a1',
      idempotencyKey: 'idem_mk_sip_1', receiptId: 'rcpt_mk_sip_1', nowIso: TEST_NOW_ISO
    });
    assert.equal(plan.request.extraOps?.length, 1);
    assert.equal(plan.request.extraOps?.[0].colName, 'siparisler');
    assert.equal(plan.request.extraOps?.[0].data['siparisDurumu'], 'Tamamlandı');

    const res = store.receive({
      receiptId: plan.request.receiptId,
      receiptNumber: 'MK-SIP-2026-0001',
      idempotencyKey: plan.request.idempotencyKey,
      actor: 'operator@synth.local',
      inventoryScopeId: TEST_SCOPE_ID,
      nowIso: TEST_NOW_ISO,
      sourceKind: plan.request.sourceKind,
      sourceRefId: plan.request.sourceRefId,
      description: plan.request.description,
      lines: plan.request.lines
    });
    assert.equal(res.status, 'APPLIED');
    assert.equal(store.parts.get('part_sip_1')?.initialQty, 30);
    assert.equal(store.stockItems.get('si_part_sip_1_loc_a1')?.quantity, 20);
    assert.equal(store.ledger.size, 1);
    assert.equal(store.outbox.size, 1);
  });

  it('routes fason and serbest multi-line mal kabul atomically and rejects missing active stock cards', () => {
    const p1 = makeSyntheticPart('part_f_1', 'SYN-200', 5);
    const p2 = makeSyntheticPart('part_s_2', 'SYN-201', 0);
    const store = new InMemoryAtomicStockStore([p1, p2]);

    const fason: SubcontractingWork = {
      id: 'fsn_1', fasonNo: 'F-01', subcontractorId: 'cari_f1',
      productCode: 'SYN-200', productName: p1.productName, quantity: 10,
      receivedQty: 0, status: 'İŞLEMEDE', sentDate: '2026-12-10'
    };
    const fPlan = buildFasonReceivePlan({
      fason, qty: 10, date: '2026-12-18', notes: 'Fason teslim',
      stokKartlari: [p1], warehouseId: 'wh_main', locationId: 'loc_a1',
      idempotencyKey: 'idem_mk_fsn_1', receiptId: 'rcpt_mk_fsn_1', nowIso: TEST_NOW_ISO
    });
    assert.equal(fPlan.request.extraOps?.[0].colName, 'fasonIsler');
    assert.equal(fPlan.request.extraOps?.[0].data['status'], 'TESLİM ALINDI');

    const cari: Cari = { id: 'cari_s1', name: 'Sentetik Tedarikçi A.Ş.' };
    const sPlan = buildSerbestReceivePlan({
      cari, date: '2026-12-18', createCariMovement: true,
      items: [
        { id: '1', productCode: 'SYN-200', productName: p1.productName, quantity: 4, unitPrice: 100, notes: '' },
        { id: '2', productCode: 'SYN-201', productName: p2.productName, quantity: 6, unitPrice: 50, notes: '' }
      ],
      stokKartlari: [p1, p2], warehouseId: 'wh_main', locationId: 'loc_b1',
      idempotencyKey: 'idem_mk_srb_1', receiptId: 'rcpt_mk_srb_1', nowIso: TEST_NOW_ISO
    });
    assert.equal(sPlan.request.lines.length, 2);
    assert.equal(sPlan.request.extraOps?.[0].colName, 'cariHareketleri');
    assert.equal(sPlan.request.extraOps?.[0].data['amount'], 700);

    store.receive({
      receiptId: sPlan.request.receiptId, receiptNumber: 'MK-SRB-2026-0001',
      idempotencyKey: sPlan.request.idempotencyKey, actor: 'operator@synth.local',
      inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      sourceKind: sPlan.request.sourceKind, sourceRefId: sPlan.request.sourceRefId,
      lines: sPlan.request.lines
    });
    assert.equal(store.parts.get('part_f_1')?.initialQty, 9);
    assert.equal(store.parts.get('part_s_2')?.initialQty, 6);

    assert.throws(
      () => buildFasonReceivePlan({
        fason: { ...fason, productCode: 'MISSING-CODE' }, qty: 1, date: '2026-12-18', notes: '',
        stokKartlari: [p1], warehouseId: 'wh_main', locationId: 'loc_a1',
        idempotencyKey: 'idem_missing', receiptId: 'rcpt_missing', nowIso: TEST_NOW_ISO
      }),
      (err: unknown) => err instanceof DomainError && err.code === 'NOT_FOUND'
    );
  });

  it('confirms legacy direct stock writers and browser alert() calls are closed in components and mal-kabul', () => {
    const mkService = readFileSync(resolve('src/app/features/mal-kabul/services/mal-kabul.service.ts'), 'utf8');
    assert.doesNotMatch(mkService, /\balert\s*\(/, 'MalKabulService must not call browser alert()');
    assert.doesNotMatch(mkService, /\bdb\.commitAtomic\s*\(/, 'MalKabulService must not bypass StockReceiptCommandService');
    assert.doesNotMatch(mkService, /colName:\s*['"]stokHareketleri['"]/, 'MalKabulService must not write legacy stokHareketleri directly');
    assert.match(mkService, /StockReceiptCommandService/);

    const featureComponents = walkTs(resolve('src/app/features')).filter(f => f.endsWith('.component.ts'));
    assert.ok(featureComponents.length > 0);
    for (const compFile of featureComponents) {
      const src = readFileSync(compFile, 'utf8');
      assert.doesNotMatch(src, /\bdb\.(?:saveStok|saveStoklar|saveStokHareketi|commitAtomic)\s*\(/, `Direct stock write in ${compFile}`);
      assert.doesNotMatch(src, /\binvDb\.(?:saveStockItem|appendLedger|commitAtomic|executeReceiptTx)\s*\(/, `Direct invDb write in ${compFile}`);
    }
  });
});
