import test from 'node:test';
import assert from 'node:assert/strict';
import { understandProductLabel } from '../recognition/label-understanding.utils';
import { detectPortPilatesLabelTemplate } from '../recognition/label-template-profiles';
import { normalizeProductName } from '../identity/normalizer.utils';

test('150x100 Port Pilates label extracts code and complete model variant', () => {
  const raw = [
    'PORT PILATES',
    'high quality and healthy living',
    'PILATES SPOR ALETİ - TOWER REFORMER',
    'SOLID BLACK CHROME',
    'MODEL (MODEL) CLASS (SINIF)',
    'PRODUCT NO (ÜRÜN KODU)',
    'PP020101010000',
    'BARCODE (BARKOD): PP020101010000',
    'YEAR (YIL) 2026',
    'GROSS WEIGHT 120 KG NET WEIGHT 110 KG',
    'MADE IN (ÜRETİM YERİ) Türkiye'
  ].join('\n');
  const label = understandProductLabel(raw);
  assert.equal(label.stockCode, 'PP020101010000');
  assert.equal(label.barcodeValue, 'PP020101010000');
  assert.equal(normalizeProductName(label.productName ?? ''), normalizeProductName('PILATES SPOR ALETİ - TOWER REFORMER SOLID BLACK CHROME'));
  const liveOcr = understandProductLabel(['MODEL: PILATES SPOR ALETİ - TOWER REFORMER SOLID BLACK CHROME', 'PRODUCT NO (URUN KODU): PP020101010000', 'BARCODE (BARKOD): PP020101010000'].join('\n'));
  assert.equal(normalizeProductName(liveOcr.productName ?? ''), normalizeProductName('PILATES SPOR ALETİ - TOWER REFORMER SOLID BLACK CHROME'));
});

test('90x25 Port Pilates label extracts code and complete model variant', () => {
  const raw = [
    'PORT PILATES',
    'PILATES SPOR ALETİ - LADDER BARREL',
    'METAL BLACK',
    'PRODUCT NO (ÜRÜN KODU)',
    'PP200701000000',
    'BARCODE (BARKOD): PP200701000000'
  ].join('\n');
  const label = understandProductLabel(raw);
  assert.equal(label.stockCode, 'PP200701000000');
  assert.equal(label.barcodeValue, 'PP200701000000');
  assert.equal(normalizeProductName(label.productName ?? ''), normalizeProductName('PILATES SPOR ALETİ - LADDER BARREL METAL BLACK'));
});

test('label template classifier separates both supplied physical sizes', () => {
  assert.equal(detectPortPilatesLabelTemplate(3.6)?.id, 'port-pilates-90x25');
  assert.equal(detectPortPilatesLabelTemplate(1.5)?.id, 'port-pilates-150x100');
  assert.equal(detectPortPilatesLabelTemplate(2.4), null);
});
