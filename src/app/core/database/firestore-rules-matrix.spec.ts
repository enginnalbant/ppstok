import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('Wave 4 — Firestore Security Rules Matrix (Guide §15.5)', () => {
  const rules = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8');

  it('denies update and delete on append-only inventoryLedger', () => {
    const ledgerBlock = rules.slice(rules.indexOf('match /inventoryLedger/{id}'), rules.indexOf('match /inventoryEvents/{id}'));
    assert.match(ledgerBlock, /allow update,\s*delete:\s*if false;/);
  });

  it('denies delete on stockReceipts, inventoryCounters, and integrationOutbox', () => {
    const receiptsBlock = rules.slice(rules.indexOf('match /stockReceipts/{id}'), rules.indexOf('match /inventoryCounters/{id}'));
    const countersBlock = rules.slice(rules.indexOf('match /inventoryCounters/{id}'), rules.indexOf('match /integrationOutbox/{id}'));
    const outboxBlock = rules.slice(rules.indexOf('match /integrationOutbox/{id}'));
    assert.match(receiptsBlock, /allow delete:\s*if false;/);
    assert.match(countersBlock, /allow delete:\s*if false;/);
    assert.match(outboxBlock, /allow delete:\s*if false;/);
  });

  it('enforces ownerUnchanged() across protected business collections to block cross-tenant moves', () => {
    assert.match(rules, /function ownerUnchanged\(\)/);
    assert.ok((rules.match(/ownerUnchanged\(\)/g) ?? []).length >= 20);
  });

  it('enforces memberships delete denial, self-elevation block, and role management guards', () => {
    assert.match(rules, /match \/memberships\/\{membershipId\}/);
    assert.match(rules, /canManageRoles\(/);
    assert.match(rules, /canWriteStock\(/);
    assert.match(rules, /incoming\(\)\.uid != request\.auth\.uid/);
    assert.match(rules, /allow delete:\s*if false;\s*\/\/\s*Revoke by setting active = false/);
  });
});
