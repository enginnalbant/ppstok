import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBulkDeleteConfirmMessage,
  pruneDeletedSelection,
  resolveBulkDeleteTargets,
  toggleFilteredSelection,
  toggleSelectionId
} from '../logic/requisition-selection.utils';

test('toggleSelectionId adds and removes individual ids without mutating input', () => {
  const initial = ['req_1', 'req_2'];
  assert.deepEqual(toggleSelectionId(initial, 'req_3'), ['req_1', 'req_2', 'req_3']);
  assert.deepEqual(toggleSelectionId(initial, 'req_1'), ['req_2']);
  assert.deepEqual(initial, ['req_1', 'req_2']);
});

test('toggleFilteredSelection selects or deselects only visible ids while keeping hidden selections', () => {
  const selected = ['hidden_1', 'vis_1'];
  const visible = ['vis_1', 'vis_2', 'vis_3'];

  const afterSelectAll = toggleFilteredSelection(selected, visible);
  assert.deepEqual(afterSelectAll, ['hidden_1', 'vis_1', 'vis_2', 'vis_3']);

  const afterDeselectAll = toggleFilteredSelection(afterSelectAll, visible);
  assert.deepEqual(afterDeselectAll, ['hidden_1']);

  assert.deepEqual(toggleFilteredSelection(['hidden_1'], []), ['hidden_1']);
});

test('resolveBulkDeleteTargets deduplicates and filters out non-existent ids', () => {
  const existing = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const targets = resolveBulkDeleteTargets(['b', 'ghost', 'a', 'b', 'missing'], existing);
  assert.deepEqual(targets, ['b', 'a']);
  assert.deepEqual(resolveBulkDeleteTargets([], existing), []);
  assert.deepEqual(resolveBulkDeleteTargets(['a'], []), []);
});

test('pruneDeletedSelection removes deleted ids and preserves others', () => {
  assert.deepEqual(pruneDeletedSelection(['a', 'b', 'c', 'd'], ['b', 'd']), ['a', 'c']);
  assert.deepEqual(pruneDeletedSelection(['a', 'b'], []), ['a', 'b']);
});

test('buildBulkDeleteConfirmMessage includes exact count', () => {
  const msg = buildBulkDeleteConfirmMessage(12);
  assert.match(msg, /12 adet satınalma talebini/);
  assert.match(msg, /geri alınamaz/);
});
