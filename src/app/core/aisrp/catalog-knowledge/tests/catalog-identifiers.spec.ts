import test from 'node:test';
import assert from 'node:assert/strict';
import { ingestCatalog } from '../ingestion/catalog-ingest.utils';
import { CatalogCodeResolver } from '../code-intelligence/code-resolver.utils';

test('barcode is indexed as a separate exact identifier', () => {
  const records = ingestCatalog([
    { row: 1, code: 'PP900001', name: 'Sample Stock A', value: null, barcode: 'PP-BAR-001' }
  ]);
  const match = new CatalogCodeResolver(records).resolve('PP-BAR-001');
  assert.equal(match.status, 'exact');
  assert.equal(match.records[0].rawCode, 'PP900001');
});

test('exact product-name lookup succeeds while duplicate normalized names stay ambiguous', () => {
  const records = ingestCatalog([
    { row: 1, code: 'PP900001', name: 'Ladder Barrel Steel', value: null },
    { row: 2, code: 'PP900002', name: 'Puf Minder Baskısız', value: null },
    { row: 3, code: 'PP900003', name: 'PUF MİNDER - BASKISIZ', value: null }
  ]);
  const resolver = new CatalogCodeResolver(records);
  assert.equal(resolver.resolve('Ladder Barrel Steel').status, 'exact');
  const ambiguous = resolver.resolve('Puf minder baskisiz');
  assert.equal(ambiguous.status, 'ambiguous');
  assert.equal(ambiguous.records.length, 2);
});
