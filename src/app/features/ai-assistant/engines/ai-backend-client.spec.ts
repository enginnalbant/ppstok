import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  fetchCanonicalDocuments,
  postCanonicalDocumentIngest,
  postCanonicalDocumentVerify,
  searchCanonicalDocuments
} from './ai-backend-client.utils';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('Canonical AI Backend Client (ADR-002 / ADR-004)', () => {
  it('fails closed when baseUrl or Bearer token is missing', async () => {
    const noUrl = await fetchCanonicalDocuments({ baseUrl: '', getIdToken: async () => 'tok' });
    assert.equal(noUrl.ok, false);

    const noTok = await fetchCanonicalDocuments({ baseUrl: 'http://127.0.0.1:8010', getIdToken: async () => null });
    assert.equal(noTok.ok, false);
    assert.match(noTok.error ?? '', /Bearer/);
  });

  it('sends Bearer authorization header for ingest, list, verify, and search calls', async () => {
    const seen: { url: string; method: string; auth: string | null }[] = [];
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      seen.push({ url: String(input), method: init?.method ?? 'GET', auth: headers.get('Authorization') });
      return new Response(JSON.stringify({ document: { id: 'doc_1' }, documents: [], matches: [] }), { status: 200 });
    }) as typeof fetch;

    const cfg = { baseUrl: 'http://127.0.0.1:8010/', getIdToken: async () => 'signed-jwt' };
    const ing = await postCanonicalDocumentIngest(cfg, { fileName: 'q.txt', mimeType: 'text/plain', rawText: 'Sac 100' });
    const lst = await fetchCanonicalDocuments(cfg);
    const ver = await postCanonicalDocumentVerify(cfg, 'doc_1', 'VERIFIED');
    const srch = await searchCanonicalDocuments(cfg, 'Sac', 3, true);

    assert.equal(ing.ok, true);
    assert.equal(lst.ok, true);
    assert.equal(ver.ok, true);
    assert.equal(srch.ok, true);
    assert.equal(seen.length, 4);
    for (const s of seen) assert.equal(s.auth, 'Bearer signed-jwt');
    assert.equal(seen[0].url, 'http://127.0.0.1:8010/api/ai/documents/ingest');
    assert.equal(seen[2].url, 'http://127.0.0.1:8010/api/ai/documents/doc_1/verify');
    assert.match(seen[3].url, /\/api\/ai\/documents\/search\?query=Sac&top_k=3&verified_only=true$/);
  });

  it('propagates HTTP error status cleanly instead of faking success', async () => {
    globalThis.fetch = (async () => new Response('Unauthorized', { status: 401, statusText: 'Unauthorized' })) as typeof fetch;
    const res = await fetchCanonicalDocuments({ baseUrl: 'http://127.0.0.1:8010', getIdToken: async () => 'bad' });
    assert.equal(res.ok, false);
    assert.equal(res.status, 401);
  });
});
