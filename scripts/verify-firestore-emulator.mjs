import assert from 'node:assert/strict';

const BASE = 'http://127.0.0.1:8080/v1/projects/demo-ppstok/databases/(default)/documents';

async function req(path, method = 'GET', token = null, body = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, text: await res.text() };
}

function fakeJwt(uid, email = 'u@demo.test', provider = 'google.com') {
  const hdr = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const pay = Buffer.from(JSON.stringify({
    sub: uid,
    user_id: uid,
    email,
    email_verified: true,
    firebase: { sign_in_provider: provider, identities: { email: [email] } },
    aud: 'demo-ppstok',
    iss: 'https://securetoken.google.com/demo-ppstok',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600
  })).toString('base64url');
  return `${hdr}.${pay}.`;
}

// 1. Unauthenticated read must be denied (403)
const unauth = await req('/stoklar/item_1');
assert.equal(unauth.status, 403, `Expected 403 for unauth read, got ${unauth.status}: ${unauth.text}`);
console.log('PASS 1: unauthenticated read denied (403)');

// 2. Self-escalation on /memberships must be denied (403)
const tokAlice = fakeJwt('alice', 'alice@demo.test');
const selfEsc = await req('/memberships/mem_alice', 'PATCH', tokAlice, {
  fields: {
    id: { stringValue: 'mem_alice' },
    ownerId: { stringValue: 'alice' },
    uid: { stringValue: 'alice' },
    businessScopeId: { stringValue: 'alice' },
    role: { stringValue: 'owner' },
    active: { booleanValue: true },
    grantedBy: { stringValue: 'alice' },
    createdAt: { stringValue: '2026-12-21T00:00:00Z' },
    updatedAt: { stringValue: '2026-12-21T00:00:00Z' }
  }
});
assert.equal(selfEsc.status, 403, `Expected 403 for membership self-escalation, got ${selfEsc.status}: ${selfEsc.text}`);
console.log('PASS 2: membership self-escalation denied (403)');

// 3. Cross-user profile write must be denied (403)
const tokBob = fakeJwt('bob', 'bob@demo.test');
const crossWrite = await req('/users/alice', 'PATCH', tokBob, {
  fields: {
    ownerId: { stringValue: 'bob' },
    email: { stringValue: 'bob@demo.test' }
  }
});
assert.equal(crossWrite.status, 403, `Expected 403 for cross-user write, got ${crossWrite.status}: ${crossWrite.text}`);
console.log('PASS 3: cross-user profile write denied (403)');

// 4. Authenticated owner profile write allowed (200)
const ownProfile = await req('/users/alice', 'PATCH', tokAlice, {
  fields: {
    ownerId: { stringValue: 'alice' },
    email: { stringValue: 'alice@demo.test' },
    displayName: { stringValue: 'Alice' }
  }
});
assert.equal(ownProfile.status, 200, `Expected 200 for own profile write, got ${ownProfile.status}: ${ownProfile.text}`);
console.log('PASS 4: authenticated owner profile write allowed (200)');

// 5. Read back own profile allowed (200), Bob reading Alice's profile denied (403)
const aliceRead = await req('/users/alice', 'GET', tokAlice);
assert.equal(aliceRead.status, 200, `Expected 200 for Alice reading own profile, got ${aliceRead.status}`);
const bobRead = await req('/users/alice', 'GET', tokBob);
assert.equal(bobRead.status, 403, `Expected 403 for Bob reading Alice profile, got ${bobRead.status}`);
console.log('PASS 5: own profile read allowed (200), cross-user read denied (403)');

// 6. Unauthenticated write to integrationOutbox denied (403)
const outboxUnauth = await req('/integrationOutbox/evt_1', 'PATCH', null, {
  fields: { eventId: { stringValue: 'evt_1' } }
});
assert.equal(outboxUnauth.status, 403, `Expected 403 for unauth outbox write, got ${outboxUnauth.status}`);
console.log('PASS 6: unauthenticated integrationOutbox write denied (403)');

// 7. Anonymous Firebase token denied on /users/{uid} (403)
const tokAnon = fakeJwt('anon_1', 'anon@demo.test', 'anonymous');
const anonWrite = await req('/users/anon_1', 'PATCH', tokAnon, {
  fields: { ownerId: { stringValue: 'anon_1' }, email: { stringValue: 'anon@demo.test' } }
});
assert.equal(anonWrite.status, 403, `Expected 403 for anonymous write, got ${anonWrite.status}`);
console.log('PASS 7: anonymous token write denied (403)');

console.log('FIRESTORE_EMULATOR_RULES_MATRIX_PASS (7/7)');
