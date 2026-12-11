import type { PiPortClassification, PiPortCsvRowInput } from '../../../models';

export function normPort(input: string): string {
  return (input || '')
    .replace(/[Çç]/g, 'c')
    .replace(/[Ğğ]/g, 'g')
    .replace(/[İIıi]/g, 'i')
    .replace(/[Öö]/g, 'o')
    .replace(/[Şş]/g, 's')
    .replace(/[Üü]/g, 'u')
    .replace(/[×*]/g, 'x')
    .toLowerCase()
    .replace(/kontplak/g, 'kontrplak')
    .replace(/pilastik/g, 'plastik')
    .replace(/klavuz/g, 'kilavuz')
    .replace(/vıda/g, 'vida')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normPortCompact(input: string): string {
  return normPort(input).replace(/[^a-z0-9]+/g, ' ').trim();
}

export function parseCsvSemicolonLine(line: string): string[] {
  const delim = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',';
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (ch === delim && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export function parsePortCsvText(raw: string): Array<PiPortCsvRowInput & { groundTruth?: Partial<PiPortClassification> }> {
  const lines = (raw || '').trim().split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length === 0) return [];
  const startIdx = /stok kodu|ürün adı|id/i.test(lines[0]) ? 1 : 0;
  const rows: Array<PiPortCsvRowInput & { groundTruth?: Partial<PiPortClassification> }> = [];

  for (let i = startIdx; i < lines.length; i++) {
    const c = parseCsvSemicolonLine(lines[i]);
    if (c.length < 3 || !c[2]) continue;
    const qtyRaw = (c[3] || '0').replace(',', '.');
    const qty = Number.parseFloat(qtyRaw);
    const hasTruth = c.length >= 7 && c[4];
    rows.push({
      id: c[0] || String(i),
      stockCode: c[1] || '',
      productName: c[2],
      anaDepoQty: Number.isFinite(qty) ? qty : 0,
      groundTruth: hasTruth
        ? {
            anaGrup: c[4],
            kategori: c[5],
            altKategori: c[6],
            variantNote: c[7] || ''
          }
        : undefined
    });
  }
  return rows;
}

function escapeCsvCell(val: string): string {
  if (val.includes(';') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function formatPortCsvOutput(results: PiPortClassification[]): string {
  const header = 'ID;Stok Kodu;Ürün Adı;Ana Depo;Ana Grup;Kategori;Alt Kategori;Varyant / Not;Güven;İnceleme Notu';
  const body = results.map(r =>
    [
      r.stockId,
      r.stockCode,
      escapeCsvCell(r.productName),
      String(r.anaDepoQty),
      r.anaGrup,
      r.kategori,
      r.altKategori,
      r.variantNote,
      r.confidenceBand,
      r.reviewNote
    ].join(';')
  );
  return [header, ...body].join('\n');
}
