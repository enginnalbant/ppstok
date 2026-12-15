import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceBarcodeConsensus, createBarcodeConsensusState } from '../recognition/frame-consensus.utils';

test('camera barcode requires two consecutive identical frame reads', () => {
  let state = createBarcodeConsensusState();
  const first = advanceBarcodeConsensus(state, 'CODE_128::PP001234', 2);
  state = first.state;
  assert.equal(first.confirmed, false);
  const second = advanceBarcodeConsensus(state, 'CODE_128::PP001234', 2);
  state = second.state;
  assert.equal(second.confirmed, true);
  assert.equal(state.consecutiveFrames, 2);
});

test('a one-frame false read cannot confirm when the next frame differs', () => {
  let state = createBarcodeConsensusState();
  state = advanceBarcodeConsensus(state, 'CODE_128::PP009999').state;
  const next = advanceBarcodeConsensus(state, 'CODE_128::PP001234', 2);
  assert.equal(next.confirmed, false);
  assert.equal(next.state.candidate, 'CODE_128::PP001234');
  assert.equal(next.state.consecutiveFrames, 1);
});

test('an empty frame resets pending barcode consensus', () => {
  let state = advanceBarcodeConsensus(createBarcodeConsensusState(), 'CODE_128::PP001234').state;
  const empty = advanceBarcodeConsensus(state, null, 2);
  assert.equal(empty.confirmed, false);
  assert.deepEqual(empty.state, createBarcodeConsensusState());
});