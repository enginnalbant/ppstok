import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';

const SOURCES = [
  { name: 'products_2026-12-10.xlsx', file: '/home/antigravity/upload/d5a56d25-23ee-412d-b7f6-1a2e69a22642/products_2026-12-10.xlsx', mode: 'ab' },
  { name: 'ürünler.xlsx', file: '/home/antigravity/upload/4df49e67-28b8-4868-8a52-667f6fffd97c/ürünler.xlsx', mode: 'ab' },
  { name: 'DEPO_YENİ_BARKODLAR.xlsx', file: '/home/antigravity/upload/528eee05-8b09-4d83-af66-42796b8cd5ec/DEPO_YENİ_BARKODLAR.xlsx', mode: 'bc' },
];

const FAMILY_MAP = {
  PP01: 'Combo Cadillac Reformer',
  PP02: 'Tower Reformer',
  PP03: 'Reformer',
  PP04: 'Trapeze Table Cadillac',
  PP19: 'Combo Chair',
  PP20: 'Ladder Barrel',
  PP21: 'Ahşap Barrel',
  PP22: 'Spine Corrector',
  PP23: 'Arc Barrel',
  PP24: 'Orbit',
  PP59: 'Platform',
};

const canon = (s) => String(s ?? '').normalize('NFKC').trim().replace(/\s+/g, '').toUpperCase();
const cleanName = (s) => String(s ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');

function inferFamily(code) {
  if (/^PP\d{12}$/.test(code)) return FAMILY_MAP[code.slice(0, 4)] || '';
  if (code.startsWith('PPOFS')) return 'Ofis & Sarf';
  if (code.startsWith('PPA')) return 'Aksesuar';
  if (code.startsWith('PPM')) return 'Makine & Parça';
  return '';
}

const byCode = new Map();
const sourceStats = [];

for (const src of SOURCES) {
  if (!fs.existsSync(src.file)) continue;
  const wb = XLSX.readFile(src.file);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
  let added = 0;
  for (const row of rows) {
    const rawCode = src.mode === 'bc' ? row[1] : row[0];
    const rawName = src.mode === 'bc' ? row[2] : row[1];
    const code = canon(rawCode);
    const name = cleanName(rawName);
    if (!code || !name || code === 'STOKKODU' || code === 'KOD' || name.toUpperCase() === 'ÜRÜN') continue;
    added++;
    const existing = byCode.get(code);
    if (!existing) {
      byCode.set(code, { c: code, n: name, f: inferFamily(code) });
    } else if (name.length > existing.n.length) {
      existing.n = name;
    }
  }
  sourceStats.push({ name: src.name, rows: added });
}

const items = [...byCode.values()]
  .sort((a, b) => a.c.localeCompare(b.c))
  .map((x) => (x.f ? [x.c, x.n, x.f] : [x.c, x.n]));

const outDir = path.resolve('src/assets/catalog');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'aurolis-reference-catalog.json');
const payload = {
  version: 'aurolis-ref-2026-12-16',
  generatedAt: new Date().toISOString(),
  totalRecords: items.length,
  sources: sourceStats,
  items,
};
fs.writeFileSync(outFile, JSON.stringify(payload), 'utf8');
console.log(`Packaged ${items.length} unique reference catalog items -> ${outFile} (${(fs.statSync(outFile).size / 1024).toFixed(1)} KB)`);
