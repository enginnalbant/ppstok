// Reads the source workbook and writes a deterministic JSON snapshot (originals untouched).
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const X = createRequire(import.meta.url)('xlsx');
const src = process.argv[2];
const out = process.argv[3] ?? 'docs/aisrp/catalog/catalog-snapshot.json';
const sheet = X.readFile(src).Sheets.Sheet1;
const rows = X.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true });
const records = rows.map((r, i) => ({ row: i + 1, code: String(r[0]), name: String(r[1]), value: r[2] === '' ? null : Number(r[2]) }));
writeFileSync(out, JSON.stringify({ source: 'products_2026-12-10.xlsx', hasHeader: false, records }));
console.log('records', records.length);
