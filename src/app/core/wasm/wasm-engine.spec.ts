import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  initWasmFromBytes,
  isWasmReady,
  wasmComputeInventoryValuation,
  wasmParseSafeNumber,
  wasmScoreTurkishMatch
} from './wasm-engine';
import { convertToTry, parseSafeNumber } from '../domain/currency.utils';
import { getItemNetPayable, getItemTotalWithVat } from '../domain/order-math.utils';

describe('Rust WebAssembly Engine Integration & Parity', () => {
  it('loads compiled siparis_engine.wasm and matches TS domain calculations exactly', async () => {
    const wasmPath = resolve('src/assets/wasm/siparis_engine.wasm');
    const bytes = readFileSync(wasmPath);
    const loaded = await initWasmFromBytes(bytes);

    assert.equal(loaded, true);
    assert.equal(isWasmReady(), true);

    assert.equal(convertToTry(10, '$'), 340);
    assert.equal(convertToTry(10, '€'), 370);
    assert.equal(wasmParseSafeNumber('1.250,50', 0), 1250.5);
    assert.equal(parseSafeNumber('2.500.000,75'), 2500000.75);

    const net = getItemNetPayable({
      quantity: 10,
      price: 200,
      discountRate: 10,
      vatType: 'excluding',
      vatRate: 20,
      tevkifatRate: '5/10'
    });
    assert.equal(net, 1980);

    const gross = getItemTotalWithVat({
      quantity: 1,
      price: 1200,
      vatType: 'including',
      vatRate: 20
    });
    assert.ok(Math.abs(gross - 1200) < 0.001);

    assert.equal(wasmScoreTurkishMatch('ÖZEN CİVATA SANAYİ', 'ozen civata'), 90);
    assert.equal(wasmScoreTurkishMatch('Çelik Levha 2mm', 'levha celik'), 60);
    assert.equal(wasmScoreTurkishMatch('Çelik Levha 2mm', 'bakir'), 0);
  });

  it('computes 10,000-item inventory valuation accurately in WASM linear memory', () => {
    const count = 10_000;
    const qtys = new Array<number>(count).fill(12.5);
    const prices = new Array<number>(count).fill(40);
    const total = wasmComputeInventoryValuation(qtys, prices);
    assert.equal(total, 5_000_000);
  });
});
