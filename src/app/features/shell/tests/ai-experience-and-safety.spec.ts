import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createIntentUndoRecord,
  validateWorkspaceIntent,
  type WorkspaceIntentProposal
} from '../ai-experience/ai-workspace-orchestrator.utils';
import {
  clearPersonalizationHistory,
  createDefaultPersonalizationProfile,
  dismissRecommendation,
  generateOptInRecommendations,
  recordAppOpenSignal,
  recordSplitPairSignal,
  validateSignalPatch
} from '../ai-experience/adaptive-personalization.utils';
import {
  createPendingConfirmationAction,
  transitionActionStatus,
  verifyApprovedParametersUnchanged
} from '../ai-experience/ai-action-safety.utils';

describe('07-ai-experience: Workspace Orchestrator', () => {
  const baseAccess = {
    uid: 'user_1',
    emailVerified: true,
    environment: 'production' as const,
    role: 'owner' as const,
    active: true,
    businessScopeId: 'biz_1',
    targetBusinessScopeId: 'biz_1'
  };

  const splitIntent: WorkspaceIntentProposal = {
    intentId: 'int_1',
    kind: 'splitWindows',
    workspaceId: 'ws_1',
    businessScopeId: 'biz_1',
    expectedStateVersion: 4,
    expiresAtMs: 20_000,
    source: 'ai-assistant',
    reason: 'Mal kabul ile satın alma siparişlerini yan yana karşılaştırın.',
    previewSummary: 'Mal Kabul + Satın Alma 50/50 bölünmüş görünüm',
    appIds: ['ppstok.receiving', 'ppstok.inventory']
  };

  it('validates valid split intent and rejects unknown apps, stale versions, and offline drafts', () => {
    const ok = validateWorkspaceIntent(splitIntent, {
      activeWorkspaceId: 'ws_1',
      activeBusinessScopeId: 'biz_1',
      currentStateVersion: 4,
      nowMs: 10_000,
      isOnline: true,
      userConfirmed: false,
      access: baseAccess
    });
    assert.equal(ok.allowed, true);
    assert.equal(ok.riskLevel, 'low-ui');

    const stale = validateWorkspaceIntent(splitIntent, {
      activeWorkspaceId: 'ws_1',
      activeBusinessScopeId: 'biz_1',
      currentStateVersion: 5,
      nowMs: 10_000,
      isOnline: true,
      userConfirmed: false,
      access: baseAccess
    });
    assert.equal(stale.allowed, false);
    assert.equal(stale.requiresPreviewRefresh, true);

    const unknownApp = validateWorkspaceIntent(
      { ...splitIntent, appIds: ['ppstok.unknown-app', 'ppstok.satinalma'] },
      {
        activeWorkspaceId: 'ws_1',
        activeBusinessScopeId: 'biz_1',
        currentStateVersion: 4,
        nowMs: 10_000,
        isOnline: true,
        userConfirmed: false,
        access: baseAccess
      }
    );
    assert.equal(unknownApp.allowed, false);

    const offlineDraft = validateWorkspaceIntent(
      { ...splitIntent, kind: 'createDraft', appIds: ['ppstok.receiving'] },
      {
        activeWorkspaceId: 'ws_1',
        activeBusinessScopeId: 'biz_1',
        currentStateVersion: 4,
        nowMs: 10_000,
        isOnline: false,
        userConfirmed: true,
        access: baseAccess
      }
    );
    assert.equal(offlineDraft.allowed, false);
    assert.equal(offlineDraft.riskLevel, 'high-domain');

    const undo = createIntentUndoRecord('int_1', 4, ['ppstok.stoklar'], 'standard', 10_000);
    assert.equal(undo.previousStateVersion, 4);
  });
});

describe('07-ai-experience: Adaptive Personalization', () => {
  it('rejects forbidden business/credential signals and generates opt-in recommendations', () => {
    const badPatch = validateSignalPatch({ stockData: [], token: 'secret', preferredDensity: 'compact' });
    assert.equal(badPatch.valid, false);
    assert.deepEqual(badPatch.rejectedKeys, ['stockData', 'token']);

    let profile = createDefaultPersonalizationProfile('user_42');
    for (let i = 0; i < 3; i += 1) {
      profile = recordSplitPairSignal(profile, 'ppstok.mal-kabul', 'ppstok.satinalma');
    }
    for (let i = 0; i < 5; i += 1) {
      profile = recordAppOpenSignal(profile, 'ppstok.stoklar');
    }
    const recs = generateOptInRecommendations(profile, 1000);
    assert.equal(recs.length, 2);
    assert.ok(recs.every(r => r.requiresOptIn === true));

    profile = dismissRecommendation(profile, recs[0].suggestionId);
    assert.equal(generateOptInRecommendations(profile, 1000).length, 1);

    const cleared = clearPersonalizationHistory(profile);
    assert.equal(generateOptInRecommendations(cleared, 1000).length, 0);
  });
});

describe('07-ai-experience: AI Business Action Safety Boundaries', () => {
  const snapshot = {
    toolId: 'stock.receive',
    targetObject: 'SKU-1042',
    quantity: 25,
    unit: 'adet',
    destination: 'ANA-DEPO',
    expectedEffect: '+25 adet stok girişi',
    businessScopeId: 'biz_1'
  };

  it('invalidates approval if parameters mutate and blocks unverified execution or blind retry', () => {
    const pending = createPendingConfirmationAction('act_1', 'idem_1', 'corr_1', snapshot);
    const unchanged = verifyApprovedParametersUnchanged(pending, snapshot);
    assert.equal(unchanged.valid, true);

    const mutated = verifyApprovedParametersUnchanged(pending, { ...snapshot, quantity: 250 });
    assert.equal(mutated.valid, false);
    assert.equal(mutated.nextStatus, 'pending-user-confirmation');

    const fakeExec = transitionActionStatus(pending, 'executed', { serverVerified: false });
    assert.equal(fakeExec.allowed, false);

    const unknownState = transitionActionStatus(pending, 'unknown-needs-reconciliation');
    assert.equal(unknownState.allowed, true);
    const blindRetry = transitionActionStatus(unknownState.record, 'executing');
    assert.equal(blindRetry.allowed, false);

    const verifiedExec = transitionActionStatus(unknownState.record, 'executed', {
      serverVerified: true,
      auditEventId: 'aud_99'
    });
    assert.equal(verifiedExec.allowed, true);
    assert.equal(verifiedExec.record.auditEventId, 'aud_99');
  });
});
