import test from 'node:test';
import assert from 'node:assert/strict';
import type { StokHareketi, StokKarti } from '../../../models';
import {
  addUniqueMultiScanItem,
  buildQuickCardEditPlan,
  buildQuickScanMovement,
  getRecentMovementsForProduct,
  removeMultiScanItem,
} from '../sessions/scan-action-helpers.utils';
import { buildLivePipelineStages } from '../intelligence/ai-evidence-comparator.utils';
import { createLockMachine, transitionToLocked } from '../sessions/lock-state-machine.utils';

const sampleCardA: StokKarti = {
  id: 'stk-a',
  productCode: 'PP002540',
  productName: 'SELÜLOZİK TİNER',
  unit: 'Adet',
  initialQty: 12,
  safetyStock: 3,
  barcode: '8690000000012',
};

const sampleCardB: StokKarti = {
  id: 'stk-b',
  productCode: 'PPOFS007',
  productName: 'SEPARATÖR PLASTİK 1-31 RAKAM',
  unit: 'Adet',
  initialQty: 5,
  safetyStock: 2,
};

test('getRecentMovementsForProduct returns newest 3 non-reversed movements with dates and quantities', () => {
  const movements: StokHareketi[] = [
    { id: 'm1', date: '2026-12-01', transactionAt: '2026-12-01T10:00:00Z', fisNo: 'F-1', type: 'Giriş', productCode: 'PP002540', productName: 'SELÜLOZİK TİNER', quantity: 5, location: 'Depo', personel: 'Ali' },
    { id: 'm2', date: '2026-12-05', transactionAt: '2026-12-05T10:00:00Z', fisNo: 'F-2', type: 'Çıkış', productCode: 'pp002540', productName: 'SELÜLOZİK TİNER', quantity: 2, location: 'Depo', personel: 'Ali' },
    { id: 'm3', date: '2026-12-10', transactionAt: '2026-12-10T10:00:00Z', fisNo: 'F-3', type: 'Giriş', productCode: 'PP002540', productName: 'SELÜLOZİK TİNER', quantity: 10, location: 'Depo', personel: 'Veli' },
    { id: 'm4', date: '2026-12-12', transactionAt: '2026-12-12T10:00:00Z', fisNo: 'F-4', type: 'Çıkış', productCode: 'PP002540', productName: 'SELÜLOZİK TİNER', quantity: 1, location: 'Depo', personel: 'Veli' },
    { id: 'm5', date: '2026-12-14', transactionAt: '2026-12-14T10:00:00Z', fisNo: 'F-5', type: 'Çıkış', productCode: 'PP002540', productName: 'SELÜLOZİK TİNER', quantity: 9, location: 'Depo', personel: 'Veli', status: 'REVERSED' },
    { id: 'm6', date: '2026-12-15', transactionAt: '2026-12-15T10:00:00Z', fisNo: 'F-6', type: 'Giriş', productCode: 'PPOFS007', productName: 'OTHER', quantity: 3, location: 'Depo', personel: 'Veli' },
  ];

  const recent = getRecentMovementsForProduct(sampleCardA, movements, 3);
  assert.equal(recent.length, 3);
  assert.deepEqual(recent.map(m => m.id), ['m4', 'm3', 'm2']);
  assert.equal(recent[0].date, '2026-12-12');
  assert.equal(recent[0].quantity, 1);
});

test('buildQuickScanMovement handles Stock In, Stock Out, negative-stock guard, and Card Edit adjustments', () => {
  const addPlan = buildQuickScanMovement(sampleCardA, 'Giriş', 8, { notes: 'Raf girişi' });
  assert.equal(addPlan.ok, true);
  assert.equal(addPlan.updatedCard?.initialQty, 20);
  assert.equal(addPlan.movement?.type, 'Giriş');
  assert.equal(addPlan.movement?.resultingQty, 20);

  const subPlan = buildQuickScanMovement(sampleCardA, 'Çıkış', 4);
  assert.equal(subPlan.ok, true);
  assert.equal(subPlan.updatedCard?.initialQty, 8);

  const overSub = buildQuickScanMovement(sampleCardA, 'Çıkış', 99);
  assert.equal(overSub.ok, false);
  assert.ok(overSub.error?.includes('Yetersiz stok'));

  const editPlan = buildQuickCardEditPlan(sampleCardA, { productName: 'SELÜLOZİK TİNER 5L', barcode: '8690000000099', initialQty: 15, safetyStock: 5 });
  assert.equal(editPlan.updatedCard.productName, 'SELÜLOZİK TİNER 5L');
  assert.equal(editPlan.updatedCard.barcode, '8690000000099');
  assert.equal(editPlan.updatedCard.initialQty, 15);
  assert.equal(editPlan.movement?.type, 'Düzeltme');
  assert.equal(editPlan.movement?.quantity, 3);
});

test('addUniqueMultiScanItem blocks clone scans and allows rescan after explicit removal', () => {
  const r1 = addUniqueMultiScanItem([], sampleCardA, 'barcode', 100);
  assert.equal(r1.isClone, false);
  assert.equal(r1.items.length, 1);

  // Scanning the exact same product again must be blocked as a clone
  const rClone = addUniqueMultiScanItem(r1.items, sampleCardA, 'code', 200);
  assert.equal(rClone.isClone, true);
  assert.equal(rClone.items.length, 1);

  // Different product is added cleanly at top of list
  const r2 = addUniqueMultiScanItem(rClone.items, sampleCardB, 'code', 300);
  assert.equal(r2.isClone, false);
  assert.equal(r2.items.length, 2);
  assert.equal(r2.items[0].productCode, 'PPOFS007');

  // Removing item allows it to be scanned again cleanly
  const removed = removeMultiScanItem(r2.items, sampleCardA.id);
  assert.equal(removed.length, 1);
  const rescan = addUniqueMultiScanItem(removed, sampleCardA, 'barcode', 400);
  assert.equal(rescan.isClone, false);
  assert.equal(rescan.items.length, 2);
});

test('buildLivePipelineStages stops all running/pulsing indicators when single scan pauses or locks on a product', () => {
  const locked = transitionToLocked(createLockMachine(), sampleCardA, 'auto', 'barcode', 'ev-lock').snapshot;
  const stages = buildLivePipelineStages({
    cameraActive: true,
    isBlurry: false,
    isObserving: true, // even if observing flag was still settling
    obs: { barcodeValue: '8690000000012', layoutDetected: true, passUsed: 'barcode_only', timestampMs: 1 },
    match: {
      tier: 'high', matchedStage: 'barcode', skippedStages: ['stock_code', 'product_name'],
      selected: sampleCardA, candidates: [], autoSelectAllowed: true, hasConflict: false,
      extractedCode: null, extractedName: null, validBarcode: '8690000000012', explanation: 'Barkod eşleşti',
    },
    sessionMode: 'single',
    lockState: locked,
    scanPaused: true,
  });
  assert.equal(stages.some(s => s.state === 'running'), false, 'No stage should keep running/pulsing after product lock');
  assert.equal(stages[6].state, 'passed');
});
