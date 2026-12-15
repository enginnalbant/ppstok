import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampDuplicateWindowMs,
  createInitialDuplicateState,
  evaluateDuplicate,
  normalizeDuplicatePolicy
} from '../engines/duplicate-scan-guard.utils';

describe('Duplicate Scan Guard Engine (Phase A)', () => {
  it('clamps duplicateWindowMs to [0, 10000] and defaults invalid values to 1500', () => {
    assert.equal(clampDuplicateWindowMs(undefined), 1500);
    assert.equal(clampDuplicateWindowMs(Number.NaN), 1500);
    assert.equal(clampDuplicateWindowMs(-500), 0);
    assert.equal(clampDuplicateWindowMs(0), 0);
    assert.equal(clampDuplicateWindowMs(2750.4), 2750);
    assert.equal(clampDuplicateWindowMs(25000), 10000);
  });

  it('normalizes duplicatePolicy to ignore by default', () => {
    assert.equal(normalizeDuplicatePolicy(undefined), 'ignore');
    assert.equal(normalizeDuplicatePolicy('warn'), 'warn');
    assert.equal(normalizeDuplicatePolicy('confirm'), 'confirm');
  });

  it('enforces exact window edges: < windowMs triggers policy, === windowMs accepts', () => {
    const settings = { duplicateWindowMs: 1500, duplicatePolicy: 'warn' as const };
    const first = evaluateDuplicate(createInitialDuplicateState(), 'PP001298', 1000, settings);
    assert.equal(first.action, 'accept');
    assert.equal(first.repeatCount, 0);

    // 1499ms later -> still inside window
    const atEdgeInside = evaluateDuplicate(first.nextState, 'PP001298', 2499, settings);
    assert.equal(atEdgeInside.action, 'warn');
    assert.equal(atEdgeInside.repeatCount, 1);
    assert.equal(atEdgeInside.remainingMs, 1);

    // 1500ms later -> window expired -> accepted and counter reset
    const atEdgeOutside = evaluateDuplicate(atEdgeInside.nextState, 'PP001298', 2500, settings);
    assert.equal(atEdgeOutside.action, 'accept');
    assert.equal(atEdgeOutside.repeatCount, 0);
  });

  it('accepts immediately when duplicateWindowMs is 0', () => {
    const settings = { duplicateWindowMs: 0, duplicatePolicy: 'confirm' as const };
    const first = evaluateDuplicate(createInitialDuplicateState(), '8690001234567', 5000, settings);
    const second = evaluateDuplicate(first.nextState, '8690001234567', 5000, settings);
    assert.equal(second.action, 'accept');
    assert.equal(second.repeatCount, 0);
  });

  it('resets counter and accepts when a different code is scanned inside the window', () => {
    const settings = { duplicateWindowMs: 3000, duplicatePolicy: 'warn' as const };
    const s1 = evaluateDuplicate(createInitialDuplicateState(), 'PP001298', 1000, settings);
    const s2 = evaluateDuplicate(s1.nextState, 'pp001298', 1200, settings);
    assert.equal(s2.action, 'warn');
    assert.equal(s2.repeatCount, 1);

    const s3 = evaluateDuplicate(s2.nextState, 'PP009999', 1400, settings);
    assert.equal(s3.action, 'accept');
    assert.equal(s3.repeatCount, 0);
    assert.equal(s3.nextState.lastCode, 'PP009999');
  });

  it('handles ignore, warn, and confirm policy variants and increments repeat counter', () => {
    const base = evaluateDuplicate(createInitialDuplicateState(), 'PP-002', 1000, { duplicateWindowMs: 2000, duplicatePolicy: 'ignore' });

    const ignored = evaluateDuplicate(base.nextState, 'PP-002', 1100, { duplicateWindowMs: 2000, duplicatePolicy: 'ignore' });
    assert.equal(ignored.action, 'ignore');
    assert.equal(ignored.repeatCount, 1);

    const warned = evaluateDuplicate(ignored.nextState, 'PP-002', 1200, { duplicateWindowMs: 2000, duplicatePolicy: 'warn' });
    assert.equal(warned.action, 'warn');
    assert.equal(warned.repeatCount, 2);

    const confirmed = evaluateDuplicate(warned.nextState, 'PP-002', 1300, { duplicateWindowMs: 2000, duplicatePolicy: 'confirm' });
    assert.equal(confirmed.action, 'confirm');
    assert.equal(confirmed.repeatCount, 3);
  });

  it('ignores empty or whitespace-only codes without mutating state', () => {
    const initial = createInitialDuplicateState();
    const res = evaluateDuplicate(initial, '   ', 1000, { duplicateWindowMs: 1500, duplicatePolicy: 'warn' });
    assert.equal(res.action, 'ignore');
    assert.deepEqual(res.nextState, initial);
  });
});
