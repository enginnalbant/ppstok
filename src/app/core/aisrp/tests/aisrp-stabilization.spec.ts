import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { StokKarti } from '../../../models';
import {
  acquireSmartOcrWorker, disposeSmartOcrWorker, getOcrWorkerSnapshot, runSerializedOcrPass,
  type CreateWorkerFn, type SmartOcrWorker,
} from '../vision/tesseract-worker-factory.utils';
import { buildCameraConstraints, CameraLeaseManager, probeCameraCapabilities } from '../capture/camera-controller.utils';
import { openPreferredCameraStream, SlidingWindowFpsMeter } from '../vision/aisrp-camera-io.utils';
import { detectLabelCandidatesFromFrame } from '../vision/multi-label-detector.utils';
import { discoverPatterns, evaluateCodeGrammar } from '../catalog-knowledge/code-intelligence/code-grammar.utils';
import { extractStructuredDescriptors, areVariantsDistinct } from '../catalog-knowledge/attributes/attribute-intelligence.utils';
import { matchVisualStockObservation } from '../recognition/visual-stock-matcher.utils';
import { buildLivePipelineStages } from '../intelligence/ai-evidence-comparator.utils';
import {
  createLockMachine, isSessionEpochCurrent, transitionToLocked, unlockLockMachine,
} from '../sessions/lock-state-machine.utils';
import { createPresenceState, observeEmptyFrame, observeFrameDetection } from '../sessions/presence-fsm.utils';
import {
  DiagnosticSessionTracker, INITIAL_STAGE_METRICS, appendDiagnosticTrace, recordStageMetric,
} from '../intelligence/pipeline-diagnostics.utils';
import type { CatalogSourceRecord } from '../catalog-knowledge/ingestion/catalog-ingest.utils';

const snap = JSON.parse(readFileSync('docs/aisrp/catalog/catalog-snapshot.json', 'utf8')) as {
  records: { row: number; code: string; name: string; value: number | null }[];
};
const catalogProducts: StokKarti[] = snap.records.map((r, i) => ({
  id: `stk-${r.row}`, productCode: r.code, productName: r.name, unit: 'Adet', initialQty: 0, safetyStock: 0,
  barcode: i === 0 ? '8690000000012' : undefined,
}));

test('13.1 Tesseract v7 worker lifecycle: [tur,eng] API, failure recovery, profiles, queue & stale cancellation', async () => {
  await disposeSmartOcrWorker();
  // Failed loader must NOT be permanently cached
  const failRes = await acquireSmartOcrWorker({ loader: async () => null });
  assert.equal(failRes.worker, null);
  assert.equal(getOcrWorkerSnapshot().lifecycle, 'FAILED');

  let initCalls = 0;
  let capturedLangs: unknown = null;
  const appliedParams: Record<string, string | number>[] = [];
  const fakeWorker: SmartOcrWorker = {
    setParameters: async (p) => { appliedParams.push(p); },
    recognize: async (img) => ({ data: { text: `READ:${String(img)}`, confidence: 92 } }),
    terminate: async () => undefined,
  };
  const fakeCreate: CreateWorkerFn = async (langs) => { initCalls++; capturedLangs = langs; return fakeWorker; };

  const [r1, r2] = await Promise.all([
    acquireSmartOcrWorker({ loader: async () => fakeCreate }),
    acquireSmartOcrWorker({ loader: async () => fakeCreate }),
  ]);
  assert.equal(initCalls, 1, 'Shared worker must initialize exactly once');
  assert.deepEqual(capturedLangs, ['tur', 'eng']);
  assert.equal(r1.worker, fakeWorker);
  assert.equal(r2.worker, fakeWorker);
  assert.equal(getOcrWorkerSnapshot().lifecycle, 'READY');

  const p1 = await runSerializedOcrPass(fakeWorker, 'CODE', { profile: 'stock_code' });
  const p2 = await runSerializedOcrPass(fakeWorker, 'NAME', { profile: 'product_name' });
  const pStale = await runSerializedOcrPass(fakeWorker, 'OLD', { profile: 'full_label', isStale: () => true });
  assert.equal(p1.text, 'READ:CODE');
  assert.equal(p2.text, 'READ:NAME');
  assert.equal(pStale.cancelled, true);
  assert.equal(appliedParams[0]['tessedit_pageseg_mode'], '7');
  assert.equal(appliedParams[1]['tessedit_char_whitelist'], '', 'Product name profile must not restrict Turkish characters');
  await disposeSmartOcrWorker();
});

test('13.2 Camera engine: 30/60 FPS negotiation, fallback, dual FPS meters, optical capabilities & lease ownership', async () => {
  const c60 = buildCameraConstraints({ maxFps: 60, highRes: true }).video as MediaTrackConstraints;
  const c30 = buildCameraConstraints({ maxFps: 30, highRes: false }).video as MediaTrackConstraints;
  assert.deepEqual(c60.frameRate, { ideal: 60, min: 30 });
  assert.deepEqual(c30.frameRate, { ideal: 30, min: 30 });

  // Simulate device rejecting 60 FPS and succeeding on 30 FPS fallback
  let attempts = 0;
  const fakeStream = { getTracks: () => [] } as unknown as MediaStream;
  const opened = await openPreferredCameraStream(undefined, 60, true, async (c) => {
    attempts++;
    const fr = (c.video as MediaTrackConstraints).frameRate as { ideal?: number };
    if (fr.ideal === 60) throw new Error('OverconstrainedError');
    return fakeStream;
  });
  assert.equal(attempts, 2);
  assert.equal(opened.fellBackTo30Fps, true);

  const camMeter = new SlidingWindowFpsMeter();
  const recMeter = new SlidingWindowFpsMeter();
  for (let i = 0; i < 60; i++) camMeter.record(1000 + i * 16);
  for (let i = 0; i < 12; i++) recMeter.record(1000 + i * 80);
  assert.equal(camMeter.record(1990) >= 55, true);
  assert.equal(recMeter.record(1990) <= 15, true);

  const fakeTrack = {
    getCapabilities: () => ({
      torch: true, zoom: { min: 1, max: 4, step: 0.1 },
      focusMode: ['continuous', 'manual'], focusDistance: { min: 0.1, max: 5, step: 0.1 },
      exposureMode: ['continuous'], exposureCompensation: { min: -2, max: 2, step: 0.2 },
      frameRate: { min: 15, max: 60 },
    }),
    getSettings: () => ({ zoom: 1.5, focusDistance: 0.5, exposureCompensation: 0, frameRate: 60 }),
  } as unknown as MediaStreamTrack;
  const caps = probeCameraCapabilities(fakeTrack);
  assert.equal(caps.manualFocus.supported, true);
  assert.equal(caps.exposureCompensation.supported, true);
  assert.equal(caps.maxFrameRate, 60);

  const mgr = new CameraLeaseManager();
  const l1 = mgr.acquire('owner-a');
  const l2 = mgr.acquire('owner-b', { preempt: false });
  assert.equal(l1.granted, true);
  assert.equal(l2.granted, false);
});

test('13.3 Multi-label region detector isolates multiple labels & falls back gracefully without critical error', () => {
  const w = 400, h = 240;
  const rgba = new Uint8ClampedArray(w * h * 4).fill(245);
  // Draw 2 distinct stacked labels (y=20..90 and y=140..210) with clean white gutter between them
  const paintLabel = (y0: number, y1: number) => {
    for (let x = 30; x <= 370; x++) {
      for (const y of [y0, y0 + 1, y1 - 1, y1]) { const i = (y * w + x) * 4; rgba[i] = rgba[i + 1] = rgba[i + 2] = 15; }
    }
    for (let y = y0 + 12; y <= y1 - 12; y += 6) {
      for (let x = 60; x <= 340; x += 4) { const i = (y * w + x) * 4; rgba[i] = rgba[i + 1] = rgba[i + 2] = 30; }
    }
  };
  paintLabel(20, 90);
  paintLabel(140, 210);
  const multi = detectLabelCandidatesFromFrame(rgba, w, h, 6);
  assert.equal(multi.length, 2, 'Should isolate 2 independent label candidates');
  assert.ok(multi[0].bounds.y !== multi[1].bounds.y);
  assert.equal(multi[0].isFallback, false);

  // Blank frame produces graceful fallback candidate (never throws / never empty array)
  const blank = new Uint8ClampedArray(200 * 100 * 4).fill(240);
  const fb = detectLabelCandidatesFromFrame(blank, 200, 100);
  assert.equal(fb.length, 1);
  assert.equal(fb[0].isFallback, true);
});

test('13.4 Catalog grammar & technical descriptors learn full 2,439-product catalog formats and compound terms', () => {
  const records: CatalogSourceRecord[] = snap.records.map(r => ({
    rowNumber: r.row, rawCode: r.code, canonicalCode: r.code.trim().toUpperCase(),
    rawName: r.name, rawColumnC: r.value, sourceFile: 'catalog-snapshot.json',
  }));
  const patterns = discoverPatterns(records);
  assert.ok(patterns.length >= 10, 'Should discover diverse stock-code grammar profiles');
  for (const code of ['PP002540', 'PPOFS007', 'PPA211000000000', 'PPM006', 'PPM016-02']) {
    const evalRes = evaluateCodeGrammar(code, patterns);
    assert.ok(evalRes.matchedPattern !== null, `Catalog grammar should recognize ${code}`);
    assert.equal(evalRes.familyRequired, false);
  }

  const desc = extractStructuredDescriptors('DIN 912 BOMBE BAŞLI VİDA M8*30 PASLANMAZ ÇELİK KUTU ÖZELKODX');
  assert.ok(desc.descriptors.some(d => d.canonicalValue === 'dome_head_screw' && d.extractionMethod === 'compound_phrase'));
  assert.ok(desc.descriptors.some(d => d.canonicalValue === 'stainless_steel' && d.extractionMethod === 'compound_phrase'));
  assert.ok(desc.descriptors.some(d => d.canonicalValue === 'DIN-912' && d.category === 'standard'));
  assert.ok(desc.descriptors.some(d => d.canonicalValue === 'M8' && d.category === 'thread'));
  assert.ok(desc.candidateUnknownTerms.some(u => u.originalExpression === 'OZELKODX' && u.verificationState === 'candidate'));
  assert.equal(areVariantsDistinct('DIN 912 M8*30 PASLANMAZ', 'ISO 7380 M8*30 PASLANMAZ'), true);
});

test('13.5 Recognition priority cascade satisfies all 9 specification scenarios without unnecessary cross-validation', () => {
  const p0 = catalogProducts[0]; // barcode = '8690000000012'
  // 1 & 4 & 5: Valid barcode matches -> STOP immediately even with absent/noisy name or unavailable OCR
  const s1 = matchVisualStockObservation({ barcodeValue: '8690000000012', nameText: 'UNREADABLE ### NOISE', timestampMs: 1 }, catalogProducts);
  assert.equal(s1.matchedStage, 'barcode');
  assert.deepEqual(s1.skippedStages, ['stock_code', 'product_name']);
  assert.equal(s1.selected?.id, p0.id);

  // 2 & 6 & 8: Invalid/absent barcode ("0") -> Stock code fallback matches & stops
  const s2 = matchVisualStockObservation({ barcodeValue: '0', codeText: 'PPOFS007', timestampMs: 1 }, catalogProducts);
  assert.equal(s2.matchedStage, 'code');
  assert.deepEqual(s2.skippedStages, ['product_name']);
  assert.equal(s2.selected?.productCode, 'PPOFS007');

  // 3: Barcode & code fail -> unique product name matches
  const s3 = matchVisualStockObservation({ barcodeValue: '0', nameText: 'SEPARATÖR PLASTİK 1-31 RAKAM', timestampMs: 1 }, catalogProducts);
  assert.equal(s3.matchedStage, 'name');
  assert.equal(s3.selected?.productCode, 'PPOFS007');

  // 7: Ambiguous product name -> displays candidates, no auto-select
  const s7 = matchVisualStockObservation({ nameText: 'SÜNGER', timestampMs: 1 }, catalogProducts);
  assert.equal(s7.autoSelectAllowed, false);

  // 9: Random visual noise -> no random product selection
  const s9 = matchVisualStockObservation({ barcodeValue: '000', rawFrameText: '@@@ ###', nameText: 'ZXQ BLUR', timestampMs: 1 }, catalogProducts);
  assert.equal(s9.selected, null);
  assert.equal(s9.autoSelectAllowed, false);
});

test('13.6 Single-product lock state machine, operator confirmation, presence-based sequential mode & diagnostics', () => {
  const pA = catalogProducts[0]; const pB = catalogProducts[1];
  let lock = createLockMachine();
  const epoch1 = lock.sessionEpoch;
  const locked = transitionToLocked(lock, pA, 'auto', 'barcode', 'ev-1');
  assert.equal(locked.changed, true);
  lock = locked.snapshot;
  // Locked product CANNOT be overwritten by subsequent frames
  const overwriteAttempt = transitionToLocked(lock, pB, 'auto', 'code', 'ev-2');
  assert.equal(overwriteAttempt.changed, false);
  assert.equal(overwriteAttempt.snapshot.lockedProduct?.id, pA.id);

  // New Scan unlocks and increments epoch -> old async results become stale
  lock = unlockLockMachine(lock);
  assert.equal(lock.state, 'READY');
  assert.equal(isSessionEpochCurrent(lock, epoch1), false);

  // Operator manual confirmation updates lock state & pipeline Step 7 reports 'passed'
  const opLock = transitionToLocked(lock, pB, 'operator_confirmed', 'name', 'ev-op').snapshot;
  const stages = buildLivePipelineStages({
    cameraActive: true, isBlurry: false, isObserving: false,
    obs: { nameText: pB.productName, timestampMs: 1 },
    match: { tier: 'medium', matchedStage: 'name', selected: null, candidates: [], autoSelectAllowed: false, hasConflict: false, extractedCode: null, extractedName: pB.productName, validBarcode: null, explanation: 'Seçim' },
    sessionMode: 'single', lockState: opLock,
  });
  assert.equal(stages[6].state, 'passed');
  assert.ok(stages[6].detailTr.includes('operatör onayıyla kilitlendi'));

  // Presence-based sequential mode: suppresses stationary label, accepts 2nd physical label of SAME SKU after absence
  let pres = createPresenceState();
  let d = observeFrameDetection(pres, pA.id, 100, { absentFramesToRearm: 2 }); pres = d.state;
  assert.equal(d.shouldEmit, true);
  d = observeFrameDetection(pres, pA.id, 200, { absentFramesToRearm: 2 }); pres = d.state;
  assert.equal(d.shouldEmit, false, 'Stationary label must be suppressed');
  pres = observeEmptyFrame(pres, { absentFramesToRearm: 2 }).state;
  pres = observeEmptyFrame(pres, { absentFramesToRearm: 2 }).state;
  d = observeFrameDetection(pres, pA.id, 400, { absentFramesToRearm: 2 });
  assert.equal(d.shouldEmit, true, '2nd physical label with same SKU must be accepted immediately after absence');

  // Structured diagnostics ordering & metrics
  const tracker = new DiagnosticSessionTracker('sess-test');
  const e1 = tracker.createEntry({ frameId: tracker.nextFrameId(), component: 'Camera', processingStage: 'camera_init', durationMs: 120, status: 'success', errorMessage: 'OK' });
  const e2 = tracker.createEntry({ frameId: tracker.nextFrameId(), component: 'OCR', processingStage: 'ocr_recognize', durationMs: 240, status: 'success', errorMessage: 'OK' });
  assert.equal(e2.sequence, e1.sequence + 1);
  assert.equal(appendDiagnosticTrace([e1], e2).length, 2);
  const metrics = recordStageMetric(recordStageMetric(INITIAL_STAGE_METRICS, 'camera_init', 120), 'ocr_recognize', 240);
  assert.equal(metrics.cameraInitMs, 120);
  assert.equal(metrics.ocrRecognizeMs, 240);
});
