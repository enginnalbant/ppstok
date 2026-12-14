import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBulkStockDeleteConfirmMessage,
  pruneDeletedStockSelection,
  resolveBulkStockDeleteTargets,
  resolveRelatedStockItemIds,
  resolveZeroStockIds,
  toggleFilteredStockSelection,
  toggleStockSelectionId
} from '../logic/stock-selection.utils';

test('toggleStockSelectionId adds and removes single stock id cleanly', () => {
  assert.deepEqual(toggleStockSelectionId([], 'st-1'), ['st-1']);
  assert.deepEqual(toggleStockSelectionId(['st-1', 'st-2'], 'st-1'), ['st-2']);
  assert.deepEqual(toggleStockSelectionId(['st-2'], 'st-3'), ['st-2', 'st-3']);
});

test('toggleFilteredStockSelection toggles only visible stock ids while preserving others', () => {
  const afterSelect = toggleFilteredStockSelection(['hidden-1'], ['v-1', 'v-2']);
  assert.deepEqual(afterSelect, ['hidden-1', 'v-1', 'v-2']);

  const afterDeselect = toggleFilteredStockSelection(afterSelect, ['v-1', 'v-2']);
  assert.deepEqual(afterDeselect, ['hidden-1']);

  assert.deepEqual(toggleFilteredStockSelection(['hidden-1'], []), ['hidden-1']);
});

test('resolveBulkStockDeleteTargets deduplicates and filters out missing stock ids', () => {
  const existing = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(resolveBulkStockDeleteTargets(['b', 'ghost', 'a', 'b'], existing), ['b', 'a']);
  assert.deepEqual(resolveBulkStockDeleteTargets([], existing), []);
  assert.deepEqual(resolveBulkStockDeleteTargets(['a'], []), []);
});

test('resolveZeroStockIds selects zero and negative initialQty stock cards', () => {
  const stocks = [
    { id: 's1', initialQty: 0 },
    { id: 's2', initialQty: 25 },
    { id: 's3', initialQty: -4 },
    { id: 's4', initialQty: 1500 }
  ];
  assert.deepEqual(resolveZeroStockIds(stocks), ['s1', 's3']);
});

test('resolveRelatedStockItemIds returns only stockItems matching deleted part ids', () => {
  const stockItems = [
    { id: 'si-1', partId: 'p-1' },
    { id: 'si-2', partId: 'p-2' },
    { id: 'si-3', partId: 'p-1' }
  ];
  assert.deepEqual(resolveRelatedStockItemIds(['p-1'], stockItems), ['si-1', 'si-3']);
  assert.deepEqual(resolveRelatedStockItemIds([], stockItems), []);
});

test('pruneDeletedStockSelection removes deleted ids and preserves others', () => {
  assert.deepEqual(pruneDeletedStockSelection(['a', 'b', 'c'], ['a', 'c']), ['b']);
  assert.deepEqual(pruneDeletedStockSelection(['a', 'b'], []), ['a', 'b']);
});

test('buildBulkStockDeleteConfirmMessage includes scope label and exact count', () => {
  const msg = buildBulkStockDeleteConfirmMessage(1250, 'Seçilen');
  assert.ok(msg.includes('Seçilen'));
  assert.ok(msg.includes('1250'));
  assert.ok(msg.includes('geri alınamaz'));
});
