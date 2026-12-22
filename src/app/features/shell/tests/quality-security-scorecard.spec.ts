import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateTouchTargetCompliance,
  hasCompleteKeyboardAlternatives,
  shouldAnnounceLiveRegion
} from '../quality/accessibility-interaction.utils';
import {
  CANONICAL_VIEWPORT_MATRIX,
  classifyWindowContainerWidth,
  resolveInputCapability,
  resolvePresentationBehavior
} from '../quality/responsive-adaptation.utils';
import {
  evaluateExternalNavigation,
  formatNonEnumeratingPermissionDenied,
  planAccountOrScopeSwitchCleanup,
  redactTelemetryFields,
  sanitizeWorkspaceStoragePayload
} from '../quality/security-privacy-boundary.utils';
import {
  DEFAULT_DIMENSION_WEIGHTS,
  evaluateReleaseScorecard,
  type CriticalGateEntry,
  type DimensionScoreEntry,
  type QualityDimensionId
} from '../quality/design-quality-scorecard.utils';

describe('08-quality: Accessibility & Responsive Adaptation', () => {
  it('verifies complete keyboard alternatives, touch targets, and live-region throttling', () => {
    assert.equal(hasCompleteKeyboardAlternatives(), true);
    assert.equal(evaluateTouchTargetCompliance({ widthPx: 44, heightPx: 44, pointerType: 'coarse' }).passed, true);
    assert.equal(evaluateTouchTargetCompliance({ widthPx: 32, heightPx: 32, pointerType: 'coarse' }).passed, false);

    const tokenSpam = shouldAnnounceLiveRegion({ kind: 'token-stream', message: 'kelime', timestampMs: 2000 }, 0);
    assert.equal(tokenSpam.announce, false);

    const err = shouldAnnounceLiveRegion({ kind: 'validation-error', message: 'Miktar pozitif olmalıdır.', timestampMs: 100 }, 90);
    assert.equal(err.announce, true);
    assert.equal(err.politeness, 'assertive');
  });

  it('classifies all 7 canonical viewports and converts overflowing windows to single-app-sheet', () => {
    assert.equal(CANONICAL_VIEWPORT_MATRIX.length, 7);
    for (const vp of CANONICAL_VIEWPORT_MATRIX) {
      const resolved = resolvePresentationBehavior(vp.width, vp.height);
      assert.equal(resolved.viewportClass, vp.expectedClass);
      assert.equal(resolved.behavior, vp.expectedBehavior);
    }
    const overflowFit = resolvePresentationBehavior(800, 600, { width: 900, height: 500 });
    assert.equal(overflowFit.behavior, 'single-app-sheet');
    assert.equal(overflowFit.convertedForFit, true);
    assert.equal(classifyWindowContainerWidth(480), 'narrow-window');
    assert.equal(resolveInputCapability(true, true), 'mixed');
  });
});

describe('08-quality: Security, Privacy & Tenant Boundaries', () => {
  it('blocks unsafe URL schemes, sanitizes workspace storage, plans logout cleanup, and redacts telemetry', () => {
    assert.equal(evaluateExternalNavigation('javascript:alert(1)').allowed, false);
    const ext = evaluateExternalNavigation('https://example.org/doc');
    assert.equal(ext.allowed, true);
    assert.equal(ext.requiresConfirmation, true);
    assert.equal(ext.rel, 'noopener noreferrer');

    const cleaned = sanitizeWorkspaceStoragePayload({
      theme: 'dark-graphite',
      accessToken: 'jwt-secret',
      businessPayload: { stock: 99 }
    });
    assert.deepEqual(cleaned.strippedKeys, ['accessToken', 'businessPayload']);
    assert.deepEqual(cleaned.sanitized, { theme: 'dark-graphite' });

    const logoutPlan = planAccountOrScopeSwitchCleanup('logout', 'uid_7');
    assert.equal(logoutPlan.closeAllScopeWindows, true);
    assert.ok(logoutPlan.storageKeyPrefixesToClear.some(k => k.includes('uid_7')));

    assert.ok(!formatNonEnumeratingPermissionDenied().includes('mevcut'));
    const telemetry = redactTelemetryFields({ event: 'window_open', userEmail: 'a@b.com', durationMs: 42 });
    assert.equal(telemetry['userEmail'], '[REDACTED]');
    assert.equal(telemetry['durationMs'], 42);
  });
});

describe('08-quality: Design Quality Scorecard & Release Gates', () => {
  const allDimensions: DimensionScoreEntry[] = (Object.keys(DEFAULT_DIMENSION_WEIGHTS) as QualityDimensionId[]).map(dim => ({
    dimension: dim,
    score: 9.2,
    weight: DEFAULT_DIMENSION_WEIGHTS[dim],
    evidence: 'Verified via automated suite and browser audit.'
  }));

  const passingGates: CriticalGateEntry[] = [
    { gate: 'keyboard-path-complete', passed: true, evidence: 'Keyboard alternative registry verified.' },
    { gate: 'readable-glass-fallback', passed: true, evidence: 'Opaque fallback verified.' },
    { gate: 'no-business-action-bypass', passed: true, evidence: 'Server-verified action safety verified.' },
    { gate: 'no-severe-overflow', passed: true, evidence: '7-viewport matrix verified.' },
    { gate: 'no-unbounded-gpu-loop', passed: true, evidence: 'Hidden-tab pause and DPR cap verified.' }
  ];

  it('passes release readiness when all 10 dimensions have evidence and all 5 critical gates pass', () => {
    const result = evaluateReleaseScorecard(allDimensions, passingGates, Date.parse('2026-12-22T00:00:00Z'));
    assert.equal(result.releaseReady, true);
    assert.equal(result.weightedScore, 9.2);
    assert.equal(result.blockedGates.length, 0);
  });

  it('blocks release if any critical gate fails without a valid unexpired waiver', () => {
    const failedGates = passingGates.map(g =>
      g.gate === 'no-business-action-bypass' ? { ...g, passed: false } : g
    );
    const blocked = evaluateReleaseScorecard(allDimensions, failedGates, Date.parse('2026-12-22T00:00:00Z'));
    assert.equal(blocked.releaseReady, false);
    assert.deepEqual(blocked.blockedGates, ['no-business-action-bypass']);
  });
});
