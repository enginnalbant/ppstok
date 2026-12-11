import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  buildPortDeepBreakdown,
  classifyPortPilatesBatch,
  classifyPortPilatesItem,
  detectPortCatalogAnomalies,
  formatPortCsvOutput,
  normPort,
  parsePortCsvText,
  summarizePortTaxonomy
} from './index';

const CSV_PATH = 'public/assets/aistudio/Stok_Kategorili_Liste_f2843d45.csv';

const REPRESENTATIVE_CSV = [
  'ID; Stok Kodu; Ürün Adı; Ana Depo',
  '1; PP649900000001; PILATES SPOR ALETİ - COMBO CADILLAC REFORMER (MDF SİYAH); 2',
  '2; PP649900000002; PILATES SPOR ALETİ - TOWER REFORMER (KATLANIR METAL BEYAZ); 1',
  '3; PP649900000003; PILATES SPOR ALETİ - BARREL (ARC BARREL AHŞAP); 0',
  '4; PP001377; BOMBE BAŞLI VİDA M8*20; 45',
  '5; PP001378; BOMBE BASLI VIDA M8X20MM; 12',
  '6; 880; FOOTBAR DIS SOMUN; 0',
  '7; PP003003; 50*50*M10 D PULSUZ STOPER; -10',
  '8; PP002452; "PÜ İPEK MAT LAKE SONKAT; BEYAZ"; 5',
  '9; PP004001; REFORMER HALAT MAKARASI - YAYLI; 8',
  '10; PP9501; PILATES EVİMİZDE LOGO; 100',
  '11; PP9502; TOHUM KARTI; 0',
  '12; PP9503; KARISIM GAZI (ARGON %88 - CO2 %12); 3'
].join('\n');

test('classifies Port Pilates stock catalog accurately without dropping rows', () => {
  if (fs.existsSync(CSV_PATH)) {
    const raw = fs.readFileSync(CSV_PATH, 'utf8');
    const parsed = parsePortCsvText(raw);
    assert.equal(parsed.length, 2439);
    const results = classifyPortPilatesBatch(parsed);
    assert.equal(results.length, 2439);

    let matchAg = 0;
    let matchKat = 0;
    let matchAk = 0;
    let matchVar = 0;
    for (let i = 0; i < parsed.length; i++) {
      const gt = parsed[i].groundTruth!;
      const pred = results[i];
      if (pred.anaGrup === gt.anaGrup) matchAg++;
      if (pred.kategori === gt.kategori) matchKat++;
      if (pred.altKategori === gt.altKategori) matchAk++;
      if (normPort(pred.variantNote) === normPort(gt.variantNote ?? '')) matchVar++;
    }
    assert.ok(matchAg / 2439 >= 0.99, `Ana Grup accuracy: ${matchAg}/2439`);
    assert.ok(matchKat / 2439 >= 0.99, `Kategori accuracy: ${matchKat}/2439`);
    assert.ok(matchAk / 2439 >= 0.98, `Alt Kategori accuracy: ${matchAk}/2439`);
    assert.ok(matchVar / 2439 >= 0.99, `Variant accuracy: ${matchVar}/2439`);
    return;
  }

  const parsed = parsePortCsvText(REPRESENTATIVE_CSV);
  assert.equal(parsed.length, 12);
  const results = classifyPortPilatesBatch(parsed);
  assert.equal(results.length, 12);
  assert.equal(results[0].anaGrup, 'MAMUL - PİLATES SPOR ALETİ');
  assert.equal(results[0].kategori, 'PILATES SPOR ALETİ - COMBO CADILLAC REFORMER');
  assert.equal(results[1].kategori, 'PILATES SPOR ALETİ - KATLANIR REFORMER');
  assert.equal(results[1].altKategori, 'KATLANIR TOWER');
  assert.equal(results[2].kategori, 'PILATES SPOR ALETİ - BARREL');
  assert.equal(results[5].kategori, 'YEDEK PARÇA - FOOTBAR');
  assert.equal(results[7].productName, 'PÜ İPEK MAT LAKE SONKAT; BEYAZ');
});

test('enforces critical domain priority rules (family beats hardware, YAYLI != yay, LOGO exception)', () => {
  const pushPul = classifyPortPilatesItem({
    id: '1', stockCode: 'PP9991', productName: 'PUSH THROUGH BAR GÖVDE PULU', anaDepoQty: 0
  });
  assert.equal(pushPul.anaGrup, 'YEDEK PARÇA / YARI MAMUL');
  assert.equal(pushPul.kategori, 'YEDEK PARÇA - PUSH THROUGH BAR');

  const pulsuz = classifyPortPilatesItem({
    id: '2', stockCode: 'PP003003', productName: '50*50*M10 D PULSUZ STOPER', anaDepoQty: -10
  });
  assert.equal(pulsuz.anaGrup, 'BAĞLANTI ELEMANLARI');
  assert.equal(pulsuz.kategori, 'KELEBEK / STOPER / AYAK (M6-M10)');
  assert.equal(pulsuz.altKategori, 'STOPER');

  const makaraYayli = classifyPortPilatesItem({
    id: '3', stockCode: 'PP004001', productName: 'REFORMER HALAT MAKARASI - YAYLI', anaDepoQty: 0
  });
  assert.equal(makaraYayli.kategori, 'ORTAK PARÇA / AKSESUAR (AİLESİZ)');
  assert.equal(makaraYayli.altKategori, 'MAKARA / HALAT');

  const logoPilates = classifyPortPilatesItem({
    id: '4', stockCode: 'PP9501', productName: 'PILATES EVİMİZDE LOGO', anaDepoQty: 0
  });
  assert.equal(logoPilates.anaGrup, 'AMBALAJ / ETİKET / LOGO');
  assert.equal(logoPilates.kategori, 'LOGO (MÜŞTERİ / MARKA)');
});

test('computes summary, anomaly audit flags, and 10-column semicolon CSV export', () => {
  const raw = fs.existsSync(CSV_PATH) ? fs.readFileSync(CSV_PATH, 'utf8') : REPRESENTATIVE_CSV;
  const parsed = parsePortCsvText(raw);
  const results = classifyPortPilatesBatch(parsed);
  const summary = summarizePortTaxonomy(results);
  const deep = buildPortDeepBreakdown(results);
  const flags = detectPortCatalogAnomalies(results);
  const csvOut = formatPortCsvOutput(results.slice(0, 5));

  assert.equal(summary.reduce((s, r) => s + r.itemCount, 0), parsed.length);
  assert.ok(deep.length >= 10);
  assert.ok(flags.some(f => f.flagType === 'NEGATIF_STOK' && f.stockCode === 'PP003003'));
  assert.ok(flags.some(f => f.flagType === 'STANDART_DISI_KOD' && f.stockCode === '880'));
  assert.equal(csvOut.split('\n')[0].split(';').length, 10);
});
