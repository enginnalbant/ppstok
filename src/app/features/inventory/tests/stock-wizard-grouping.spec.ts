import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { StockWizardParsedItem } from '../../../core/import-export/stock-wizard-analyzer.utils';
import { groupMissingWizardItems } from '../engines/stock-wizard-grouping.utils';

function makeMissing(productCode: string, productName: string, newQty: number, selectedToAdd = false): StockWizardParsedItem {
  return {
    id: `new-${productCode}`,
    productCode,
    productName,
    barcode: '-',
    unit: 'Adet',
    currentQty: 0,
    newQty,
    delta: newQty,
    found: false,
    isNewRecord: true,
    selectedToAdd,
    card: null,
    shouldUpdateCode: false,
    newProductCode: ''
  };
}

describe('Unmatched Stock Prefix Grouping Engine', () => {
  const SAMPLE: StockWizardParsedItem[] = [
    { ...makeMissing('PP001298', '5MM SAC', 25), found: true, isNewRecord: false },
    makeMissing('PP-YAY-01', 'Reformer Yay Mavi', 10, true),
    makeMissing('PP-YAY-02', 'Reformer Yay Kırmızı', 15, false),
    makeMissing('PP-YAY-03', 'Reformer Yay Sarı', 5, true),
    makeMissing('AL0010', 'Alüminyum Profil 40x40', 20, false),
    makeMissing('AL0025', 'Alüminyum Makara 60mm', 12, false),
    makeMissing('VD-01', 'Vidalı Ayak 10mm', 40, false),
    makeMissing('VD-02', 'Vida M8 İmbus', 100, true),
    makeMissing('CAD-100', 'Cadillac Bar Uzun', 4, false),
    makeMissing('TOP-01', 'Pilates Topu 65cm', 8, false)
  ];

  it('groups unmatched items by similar starting product names (multi-word, single-word, stem, and singletons)', () => {
    const groups = groupMissingWizardItems(SAMPLE, 'name');
    assert.equal(groups.some(g => g.items.some(i => i.productCode === 'PP001298')), false);

    const reformerGroup = groups.find(g => g.label === 'Reformer Yay');
    assert.ok(reformerGroup);
    assert.equal(reformerGroup.items.length, 3);
    assert.equal(reformerGroup.selectedCount, 2);
    assert.equal(reformerGroup.totalQty, 30);

    const aluGroup = groups.find(g => g.label === 'Alüminyum');
    assert.ok(aluGroup);
    assert.equal(aluGroup.items.length, 2);
    assert.equal(aluGroup.totalQty, 32);

    const vidaGroup = groups.find(g => g.label.startsWith('Vida'));
    assert.ok(vidaGroup);
    assert.equal(vidaGroup.items.length, 2);
    assert.equal(vidaGroup.selectedCount, 1);

    const singletons = groups.find(g => g.isSingletonBucket);
    assert.ok(singletons);
    assert.equal(singletons.items.length, 2);
  });

  it('groups unmatched items by stock code series prefix', () => {
    const groups = groupMissingWizardItems(SAMPLE, 'code');

    const ppYay = groups.find(g => g.label === 'PP-YAY Serisi');
    assert.ok(ppYay);
    assert.equal(ppYay.items.length, 3);
    assert.equal(ppYay.selectedCount, 2);

    const aluSeries = groups.find(g => g.label === 'AL Serisi');
    assert.ok(aluSeries);
    assert.equal(aluSeries.items.length, 2);

    const vdSeries = groups.find(g => g.label === 'VD Serisi');
    assert.ok(vdSeries);
    assert.equal(vdSeries.items.length, 2);
  });
});
