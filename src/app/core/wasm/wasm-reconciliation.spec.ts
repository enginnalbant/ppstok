import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  initWasmFromBytes,
  wasmComputeMutabakat,
  wasmComputeReconciliation,
  type WasmReconciliationResult
} from './wasm-engine';

function computeReconciliationJs(
  amounts: number[],
  directions: Array<'A' | 'B'>
): WasmReconciliationResult {
  const len = Math.min(amounts.length, directions.length);
  const runningBalances: number[] = [];
  let running = 0;
  let totalCredit = 0;
  let totalDebit = 0;

  for (let i = 0; i < len; i++) {
    const amt = Number.isFinite(amounts[i]) ? amounts[i] : 0;
    if (directions[i] === 'A') {
      running += amt;
      totalCredit += amt;
    } else {
      running -= amt;
      totalDebit += amt;
    }
    runningBalances.push(running);
  }
  return { runningBalances, totalBalance: running, totalCredit, totalDebit };
}

function computeMutabakatJs(ourBalance: number, supplierBalance: number) {
  const diff = Math.abs(Math.abs(ourBalance) - Math.abs(supplierBalance));
  return { diff, isReconciled: diff < 0.01 };
}

describe('Rust WASM Reconciliation & Mutabakat Parity', () => {
  it('matches JS running balances, totals, and mutabakat diff exactly', async () => {
    const bytes = readFileSync(resolve('src/assets/wasm/siparis_engine.wasm'));
    assert.equal(await initWasmFromBytes(bytes), true);

    const amounts = [12500.75, 4200.25, 8900.0, 17200.5, 3100.1, 600.1];
    const directions: Array<'A' | 'B'> = ['A', 'B', 'A', 'B', 'A', 'B'];

    const jsRes = computeReconciliationJs(amounts, directions);
    const wasmRes = wasmComputeReconciliation(amounts, directions);
    assert.ok(wasmRes);

    assert.equal(wasmRes.runningBalances.length, jsRes.runningBalances.length);
    for (let i = 0; i < jsRes.runningBalances.length; i++) {
      assert.ok(Math.abs(wasmRes.runningBalances[i] - jsRes.runningBalances[i]) < 1e-9);
    }
    assert.ok(Math.abs(wasmRes.totalBalance - jsRes.totalBalance) < 1e-9);
    assert.ok(Math.abs(wasmRes.totalCredit - jsRes.totalCredit) < 1e-9);
    assert.ok(Math.abs(wasmRes.totalDebit - jsRes.totalDebit) < 1e-9);

    const emptyRes = wasmComputeReconciliation([], []);
    assert.deepEqual(emptyRes, {
      runningBalances: [],
      totalBalance: 0,
      totalCredit: 0,
      totalDebit: 0
    });

    const cases: Array<[number, number]> = [
      [15000.0, 15000.0],
      [-15000.0, 15000.004],
      [15000.0, 14999.98],
      [0, 0.009],
      [0, 0.01]
    ];
    for (const [our, sup] of cases) {
      const jsMut = computeMutabakatJs(our, sup);
      const wasmMut = wasmComputeMutabakat(our, sup);
      assert.ok(wasmMut);
      assert.ok(Math.abs(wasmMut.diff - jsMut.diff) < 1e-9);
      assert.equal(wasmMut.isReconciled, jsMut.isReconciled);
    }
  });

  it('maintains parity across 5,000 Cari movements in WASM linear memory', () => {
    const count = 5_000;
    const amounts: number[] = new Array(count);
    const directions: Array<'A' | 'B'> = new Array(count);
    for (let i = 0; i < count; i++) {
      amounts[i] = ((i * 37) % 1000) + 0.25;
      directions[i] = i % 3 === 0 ? 'B' : 'A';
    }
    const jsRes = computeReconciliationJs(amounts, directions);
    const wasmRes = wasmComputeReconciliation(amounts, directions);
    assert.ok(wasmRes);
    assert.ok(Math.abs(wasmRes.totalBalance - jsRes.totalBalance) < 1e-6);
    assert.ok(Math.abs(wasmRes.totalCredit - jsRes.totalCredit) < 1e-6);
    assert.ok(Math.abs(wasmRes.totalDebit - jsRes.totalDebit) < 1e-6);
    assert.ok(
      Math.abs(wasmRes.runningBalances[count - 1] - jsRes.runningBalances[count - 1]) < 1e-6
    );
  });
});
