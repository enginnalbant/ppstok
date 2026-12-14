import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeQuality, ingestCatalog } from '../ingestion/catalog-ingest.utils';
import { discoverPatterns, OBSERVED_FAMILIES } from '../code-intelligence/code-grammar.utils';
import { CatalogCodeResolver } from '../code-intelligence/code-resolver.utils';

const snap = JSON.parse(readFileSync('docs/aisrp/catalog/catalog-snapshot.json', 'utf8'));
const records = ingestCatalog(snap.records);
const resolver = new CatalogCodeResolver(records);

test('quality report matches the source facts', () => {
  const q = analyzeQuality(records);
  assert.equal(q.total, 2439);
  assert.equal(q.uniqueCodes, 2439);
  assert.equal(q.uniqueNames, 2438);
  assert.equal(q.duplicateCanonicalCodes.length, 0);
  assert.equal(q.duplicateNameGroups.length, 1);
  assert.equal(q.duplicateNameGroups[0].codes.length, 2);
  assert.equal(q.nonZeroValues, 148);
});

test('every imported code is exactly retrievable, originals untouched', () => {
  for (const r of records) {
    const m = resolver.resolve(r.rawCode);
    assert.equal(m.status, 'exact', r.rawCode);
    assert.equal(m.records[0].rawCode, r.rawCode);
  }
});

test('duplicate-name pair stays two distinct products', () => {
  const [a, b] = analyzeQuality(records).duplicateNameGroups[0].codes;
  assert.notEqual(resolver.resolve(a).records[0], resolver.resolve(b).records[0]);
});

test('families need the full code profile, never the prefix alone', () => {
  const counts: Record<string, number> = {};
  for (const r of records) {
    const f = resolver.resolve(r.rawCode).family;
    if (f) counts[f] = (counts[f] ?? 0) + 1;
  }
  assert.equal(counts['Combo Cadillac Reformer'], 462);
  assert.equal(counts['Tower Reformer'], 528);
  assert.equal(counts['Reformer'], 176);
  assert.equal(Object.keys(counts).length, Object.keys(OBSERVED_FAMILIES).length);
  const shortPP01 = records.filter((r) => r.rawCode.startsWith('PP01') && r.rawCode.length !== 14);
  for (const r of shortPP01) assert.equal(resolver.resolve(r.rawCode).family, null);
});

test('pattern registry covers all records', () => {
  const p = discoverPatterns(records);
  assert.equal(p.reduce((s, x) => s + x.count, 0), 2439);
});

test('OCR correction is contextual and never overrides exact', () => {
  const sample = records.find((r) => r.rawCode.length === 14)!.rawCode;
  const noisy = sample.slice(0, 5) + 'O' + sample.slice(6);
  const exactNoisy = records.some((r) => r.rawCode === noisy);
  const m = resolver.resolve(sample.replace(/0/g, 'O'));
  if (!exactNoisy) assert.ok(['corrected', 'ambiguous', 'unresolved'].includes(m.status));
  assert.equal(resolver.resolve(sample).status, 'exact');
  const c = resolver.resolve('PPO10000000000'.slice(0, 14));
  assert.notEqual(c.status, 'exact');
});
