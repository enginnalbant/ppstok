import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUserDbRecord, hasRolePermission, normalizePhoneE164 } from '../../models/auth.models';
import { hashSecretSha256, mapFirebaseAuthError, phoneToAccountEmail } from './auth-db.utils';

test('normalizePhoneE164 normalizes Turkish and international phone numbers', () => {
  assert.equal(normalizePhoneE164('0532 123 45 67'), '+905321234567');
  assert.equal(normalizePhoneE164('5321234567'), '+905321234567');
  assert.equal(normalizePhoneE164('+90 532 123 45 67'), '+905321234567');
  assert.equal(normalizePhoneE164('905321234567'), '+905321234567');
  assert.equal(normalizePhoneE164('12345'), null);
});

test('buildUserDbRecord builds least-privilege user DB records for Google, Phone, and Guest', () => {
  const g = buildUserDbRecord({ uid: 'u-1', email: 'a@b.com', displayName: 'Engin', provider: 'google', nowIso: '2026-12-15T00:00:00Z' });
  assert.equal(g.provider, 'google');
  assert.equal(g.role, 'viewer');
  assert.equal(g.isGuest, false);
  assert.equal(g.createdAt, '2026-12-15T00:00:00Z');

  const p = buildUserDbRecord({ uid: 'u-2', phoneNumber: '+905321234567', provider: 'phone', existingCreatedAt: '2026-01-01T00:00:00Z', nowIso: '2026-12-15T00:00:00Z' });
  assert.equal(p.provider, 'phone');
  assert.equal(p.displayName, '+905321234567');
  assert.equal(p.createdAt, '2026-01-01T00:00:00Z');

  const guest = buildUserDbRecord({ uid: 'g-1', provider: 'guest' });
  assert.equal(guest.isGuest, true);
  assert.equal(guest.role, 'viewer');
  assert.equal(hasRolePermission(guest.role, 'inventory:read'), true);
  assert.equal(hasRolePermission(guest.role, 'inventory:write'), false);
});

test('auth-db.utils maps Firebase errors, generates phone account email, and hashes secrets deterministically', async () => {
  assert.equal(phoneToAccountEmail('0532 123 45 67'), 'tel_905321234567@phone.ppstok.local');
  assert.ok(mapFirebaseAuthError({ code: 'auth/unauthorized-domain' }, 'google').includes('Authorized domains'));
  assert.ok(mapFirebaseAuthError({ code: 'auth/billing-not-enabled' }, 'phone').includes('Telefon + Şifre'));
  const h1 = await hashSecretSha256('sifre123', 'uid-1');
  const h2 = await hashSecretSha256('sifre123', 'uid-1');
  const h3 = await hashSecretSha256('baska', 'uid-1');
  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});
