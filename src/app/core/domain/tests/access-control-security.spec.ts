import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  ROLE_PERMISSION_MATRIX,
  assertAccess,
  deriveVerifiedActor,
  evaluateAccess,
  resolveRuntimeEnvironment,
  sanitizeAuditPayload,
  shouldRequireLogin,
  type AccessContext,
  type AppPermissionAction,
  type AppRole
} from '../access-control.utils';
import { DomainError } from '../domain-errors.utils';
import { purgeSensitiveBrowserState, type StorageLike } from '../../database/session-cleanup.utils';

function makeMockStorage(initial: Record<string, string>): StorageLike & { store: Map<string, string> } {
  const store = new Map(Object.entries(initial));
  return {
    store,
    get length() { return store.size; },
    key(index: number) { return Array.from(store.keys())[index] ?? null; },
    removeItem(key: string) { store.delete(key); }
  };
}

function makeCtx(overrides: Partial<AccessContext> = {}): AccessContext {
  return {
    uid: 'user_synth_01',
    email: 'operator@synth.local',
    emailVerified: true,
    isAnonymous: false,
    environment: 'production',
    role: 'warehouse_operator',
    active: true,
    businessScopeId: 'biz_synth_a',
    targetBusinessScopeId: 'biz_synth_a',
    ...overrides
  };
}

describe('A3 Environment Isolation & Login Requirement', () => {
  it('separates demo, preview, staging, and production and enforces login in staging/production', () => {
    assert.equal(resolveRuntimeEnvironment('localhost'), 'demo');
    assert.equal(resolveRuntimeEnvironment('127.0.0.1'), 'demo');
    assert.equal(resolveRuntimeEnvironment('ais-pre-abc.europe-west2.run.app'), 'preview');
    assert.equal(resolveRuntimeEnvironment('ppstok.vercel.app'), 'preview');
    assert.equal(resolveRuntimeEnvironment('staging.ppstok.com'), 'staging');
    assert.equal(resolveRuntimeEnvironment('erp.ppstok.com'), 'production');

    assert.equal(shouldRequireLogin('demo'), false);
    assert.equal(shouldRequireLogin('preview'), false);
    assert.equal(shouldRequireLogin('staging'), true);
    assert.equal(shouldRequireLogin('production'), true);
  });
});

describe('A3 Role, Scope, Identity Separation & Audit Sanitization', () => {
  it('enforces granular role-action permissions and separates AI / worker / human identities', () => {
    const cases: Array<[AppRole, AppPermissionAction, boolean]> = [
      ['owner', 'manage_roles', true],
      ['admin', 'reverse_receipt', true],
      ['warehouse_operator', 'write_stock', true],
      ['warehouse_operator', 'reverse_receipt', false],
      ['warehouse_operator', 'manage_roles', false],
      ['warehouse_operator', 'export_data', false],
      ['purchasing', 'approve_order', true],
      ['purchasing', 'write_stock', false],
      ['finance', 'reverse_receipt', true],
      ['finance', 'manage_roles', false],
      ['viewer', 'read', true],
      ['viewer', 'write_stock', false],
      ['ai_service', 'read', true],
      ['ai_service', 'write_stock', false],
      ['ai_service', 'manage_roles', false],
      ['event_worker', 'write_outbox_status', true],
      ['event_worker', 'write_stock', false]
    ];

    for (const [role, action, expected] of cases) {
      assert.equal(
        evaluateAccess(makeCtx({ role }), action).allowed,
        expected,
        `role=${role} action=${action}`
      );
    }
    assert.ok(ROLE_PERMISSION_MATRIX.ai_service.length === 1);
  });

  it('denies anonymous, unverified email, revoked membership, and cross-business access immediately', () => {
    assert.equal(evaluateAccess(makeCtx({ isAnonymous: true }), 'read').allowed, false);
    assert.equal(evaluateAccess(makeCtx({ emailVerified: false }), 'read').allowed, false);
    assert.equal(evaluateAccess(makeCtx({ active: false }), 'read').allowed, false);
    assert.equal(evaluateAccess(makeCtx({ targetBusinessScopeId: 'biz_other' }), 'read').allowed, false);
    assert.throws(
      () => assertAccess(makeCtx({ active: false }), 'write_stock'),
      (err: unknown) => err instanceof DomainError && err.code === 'UNAUTHORIZED'
    );
  });

  it('derives verified actor from session and strips PII/secrets from audit payloads', () => {
    assert.equal(
      deriveVerifiedActor({ uid: 'u1', email: 'a@b.com', emailVerified: true, isAnonymous: false, environment: 'production' }),
      'a@b.com'
    );
    assert.throws(
      () => deriveVerifiedActor({ uid: null, environment: 'production' }),
      (err: unknown) => err instanceof DomainError && err.code === 'UNAUTHORIZED'
    );
    assert.throws(
      () => deriveVerifiedActor({ uid: 'u2', email: 'u2@b.com', emailVerified: false, environment: 'production' }),
      (err: unknown) => err instanceof DomainError && err.code === 'UNAUTHORIZED'
    );
    assert.equal(deriveVerifiedActor({ uid: null, environment: 'preview' }), 'local-demo:preview');

    const sanitized = sanitizeAuditPayload({
      transactionId: 'tx_1', actor: 'a@b.com', outcome: 'APPLIED',
      token: 'secret-jwt', password: '123', phone: '555', rawOcr: 'base64...', nested: { apiKey: 'k', ok: true }
    });
    assert.equal(sanitized['transactionId'], 'tx_1');
    assert.equal(sanitized['token'], undefined);
    assert.equal(sanitized['password'], undefined);
    assert.equal(sanitized['phone'], undefined);
    assert.equal(sanitized['rawOcr'], undefined);
    assert.equal((sanitized['nested'] as Record<string, unknown>)['apiKey'], undefined);
    assert.equal((sanitized['nested'] as Record<string, unknown>)['ok'], true);
  });
});

describe('A3 Logout Cache Cleanup & Firestore Rules Hardening Contract', () => {
  it('purges sensitive local collections, OCR/camera drafts, and export caches on logout', () => {
    const local = makeMockStorage({
      st_local_col_v1_stoklar: '[{"id":"1"}]',
      ocr_draft_last: 'data:image/png;base64,AAA',
      aisrp_session_1: '{"frames":1}',
      export_temp_csv: 'a;b',
      theme_preference: 'light'
    });
    const session = makeMockStorage({
      camera_frame_buf: 'raw',
      ppstok_recent_query: 'SYN-1',
      ui_sidebar: 'open'
    });

    const res = purgeSensitiveBrowserState(local, session);
    assert.equal(res.purgedLocalKeys, 4);
    assert.equal(res.purgedSessionKeys, 2);
    assert.equal(local.store.has('st_local_col_v1_stoklar'), false);
    assert.equal(local.store.has('ocr_draft_last'), false);
    assert.equal(local.store.has('theme_preference'), true);
    assert.equal(session.store.has('camera_frame_buf'), false);
    assert.equal(session.store.has('ui_sidebar'), true);
  });

  it('enforces non-anonymous verified auth, membership non-self-escalation, Ters Fiş lock, and blueprint coverage in firestore.rules', () => {
    const rules = readFileSync(resolve('firestore.rules'), 'utf8');
    const bp = JSON.parse(readFileSync(resolve('firebase-blueprint.json'), 'utf8')) as { firestore: Record<string, unknown> };

    assert.match(rules, /request\.auth\.token\.email_verified == true/);
    assert.match(rules, /sign_in_provider != 'anonymous'/);
    assert.match(rules, /match \/memberships\/\{membershipId\}/);
    assert.match(rules, /incoming\(\)\.uid != request\.auth\.uid/);
    assert.match(rules, /'Ters Fiş'/);
    assert.match(rules, /canReverseReceipt\(existing\(\)\.ownerId\)/);
    assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
    // Ensure zero blanket "allow list: if isSignedIn();" without resource ownership filter
    assert.doesNotMatch(rules, /allow list:\s*if isSignedIn\(\);/);

    for (const colName of Object.keys(bp.firestore)) {
      assert.ok(rules.includes(`match /${colName}/`), `firestore.rules missing match block for ${colName}`);
    }
  });
});
