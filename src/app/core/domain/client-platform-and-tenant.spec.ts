import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateAccess } from './access-control.utils';
import {
  neutralizeSpreadsheetFormula,
  parseLocalizedNumberStrict,
  sortSearchResultsByPrecedence
} from './import-search-safety.utils';
import {
  evaluateOfflineCapability,
  isTransactionalWriteFinal,
  validateQueueReplayAuthorization
} from './offline-command-policy.utils';

describe('Client Platform (01–05) & Tenant Isolation Matrix (Delivery 06)', () => {
  it('blocks high-impact financial, reversal & approval actions offline (Spec 03)', () => {
    assert.equal(evaluateOfflineCapability('RECORD_PAYMENT').allowedOffline, false);
    assert.equal(evaluateOfflineCapability('FINALIZE_FINANCIAL_DOC').allowedOffline, false);
    assert.equal(evaluateOfflineCapability('REVERSE_RECEIPT').allowedOffline, false);
    assert.equal(evaluateOfflineCapability('APPROVE_ACTION').allowedOffline, false);
    assert.equal(evaluateOfflineCapability('CREATE_MOVEMENT_RECEIPT').behavior, 'QUEUE_WITH_IDEMPOTENCY');
    assert.equal(evaluateOfflineCapability('BROWSE_CATALOGUE').behavior, 'ALLOW_CACHED');
    assert.equal(isTransactionalWriteFinal('submitting'), false);
    assert.equal(isTransactionalWriteFinal('conflict'), true);
  });

  it('rejects queued offline replay when membership is revoked, scope mismatches, or key missing (Specs 03 & 06)', () => {
    const base = {
      hasActiveSession: true, membershipActive: true, commandScopeId: 'scope-a', activeScopeId: 'scope-a',
      rolePermitted: true, schemaVersion: 1, supportedSchemaVersion: 1, idempotencyKey: 'idem-1'
    };
    assert.equal(validateQueueReplayAuthorization(base).allowed, true);
    assert.equal(validateQueueReplayAuthorization({ ...base, membershipActive: false }).code, 'MEMBERSHIP_REVOKED');
    assert.equal(validateQueueReplayAuthorization({ ...base, commandScopeId: 'scope-b' }).code, 'SCOPE_MISMATCH');
    assert.equal(validateQueueReplayAuthorization({ ...base, rolePermitted: false }).code, 'PERMISSION_DENIED');
    assert.equal(validateQueueReplayAuthorization({ ...base, schemaVersion: 2 }).code, 'SCHEMA_MISMATCH');
    assert.equal(validateQueueReplayAuthorization({ ...base, idempotencyKey: '' }).code, 'MISSING_IDEMPOTENCY_KEY');
  });

  it('parses TR/EN localized numbers strictly without coercing invalid values to zero (Spec 04)', () => {
    assert.deepEqual(parseLocalizedNumberStrict('1.250,50', 'tr-TR'), { ok: true, value: 1250.5 });
    assert.deepEqual(parseLocalizedNumberStrict('1,250.50', 'en-US'), { ok: true, value: 1250.5 });
    assert.equal(parseLocalizedNumberStrict('1,250.50', 'tr-TR').ok, false);
    assert.equal(parseLocalizedNumberStrict('', 'tr-TR').ok, false);
    assert.equal(parseLocalizedNumberStrict('abc', 'en-US').ok, false);
    assert.equal(neutralizeSpreadsheetFormula('=CMD|"/c calc"!A0'), "'=CMD|\"/c calc\"!A0");
    assert.equal(neutralizeSpreadsheetFormula('SAC-5MM'), 'SAC-5MM');
  });

  it('ranks exact verified identifiers strictly above semantic suggestions (Spec 05)', () => {
    const sorted = sortSearchResultsByPrecedence([
      { id: 'sem', matchKind: 'SEMANTIC_SUGGESTION' as const },
      { id: 'tok', matchKind: 'TOKEN_PHRASE' as const },
      { id: 'exact', matchKind: 'EXACT_VERIFIED_ID' as const },
      { id: 'alias', matchKind: 'VERIFIED_ALIAS' as const }
    ]);
    assert.deepEqual(sorted.map(x => x.id), ['exact', 'alias', 'tok', 'sem']);
  });

  it('enforces role & revoked-membership tenant isolation matrix (Delivery Spec 06)', () => {
    const baseCtx = {
      uid: 'u1', emailVerified: true, environment: 'production' as const,
      businessScopeId: 'scope-a', targetBusinessScopeId: 'scope-a'
    };
    assert.equal(evaluateAccess({ ...baseCtx, role: 'viewer', active: true }, 'read').allowed, true);
    assert.equal(evaluateAccess({ ...baseCtx, role: 'viewer', active: true }, 'write_stock').allowed, false);
    assert.equal(evaluateAccess({ ...baseCtx, role: 'warehouse_operator', active: true }, 'write_stock').allowed, true);
    assert.equal(evaluateAccess({ ...baseCtx, role: 'warehouse_operator', active: true, targetBusinessScopeId: 'scope-b' }, 'write_stock').allowed, false);
    assert.equal(evaluateAccess({ ...baseCtx, role: 'purchasing', active: true }, 'approve_order').allowed, true);
    assert.equal(evaluateAccess({ ...baseCtx, role: 'purchasing', active: true }, 'reverse_receipt').allowed, false);
    assert.equal(evaluateAccess({ ...baseCtx, role: 'finance', active: true }, 'reverse_receipt').allowed, true);
    assert.equal(evaluateAccess({ ...baseCtx, role: 'admin', active: false }, 'write_stock').allowed, false);
  });
});
