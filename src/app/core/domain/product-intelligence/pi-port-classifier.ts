import type {
  PiPortClassification,
  PiPortCsvRowInput,
  PiPortDeepBreakdownRow,
  PiPortSummaryRow
} from '../../../models';
import { normPort } from './pi-port-normalize';
import { matchCoatingsAndTools, matchFasteners, matchRawTextilePackOverhead } from './pi-port-rules-industrial';
import { matchFinishedMachine, matchReadyAccessory, matchSparePartOrSpring, type PortTaxonomyHit } from './pi-port-rules-parts';

export function classifyPortPilatesItem(row: PiPortCsvRowInput): PiPortClassification {
  const norm = normPort(row.productName);
  const code = (row.stockCode || '').trim();

  let hit: PortTaxonomyHit | null =
    (norm.endsWith('logo') || norm.includes('logo'))
      ? { anaGrup: 'AMBALAJ / ETİKET / LOGO', kategori: 'LOGO (MÜŞTERİ / MARKA)', altKategori: 'LOGO', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' }
      : (norm.includes('sticker') || norm.includes('etiket') || norm.includes('tohum karti') || norm.includes('do not cutting'))
        ? { anaGrup: 'AMBALAJ / ETİKET / LOGO', kategori: 'ETİKET / STICKER / KART', altKategori: 'ETİKET-STICKER', variantNote: '', confidenceBand: norm.includes('tohum karti') ? 'MEDIUM' : 'HIGH', reviewNote: norm.includes('tohum karti') ? 'Tohum kartı promosyon/ambalaj içi kart varsayıldı.' : '' }
        : (norm.includes('kolisi') || norm.includes('kutusu') || norm.includes('puf minder'))
          ? { anaGrup: 'AMBALAJ / ETİKET / LOGO', kategori: 'KOLİ / KUTU (BASKILI AMBALAJ)', altKategori: norm.includes('kolisi') ? 'KOLİ' : 'KUTU / MİNDER KUTUSU', variantNote: '', confidenceBand: 'HIGH', reviewNote: '' }
          : null;

  if (!hit) hit = matchReadyAccessory(code, norm);
  if (!hit) hit = matchFinishedMachine(code, row.productName, norm);
  if (!hit) hit = matchSparePartOrSpring(code, norm);
  if (!hit) hit = matchFasteners(norm);
  if (!hit) hit = matchCoatingsAndTools(code, norm);
  if (!hit) hit = matchRawTextilePackOverhead(code, norm);

  const resolved: PortTaxonomyHit = hit ?? {
    anaGrup: `NEW: ${row.productName.split(' ')[0] || 'SINIFLANDIRILMADI'}`,
    kategori: 'NEW: İNCELEME GEREKLİ',
    altKategori: 'BELİRSİZ',
    variantNote: '',
    confidenceBand: 'LOW',
    reviewNote: 'Mevcut 11 ana grup kuralıyla kesin eşleşme bulunamadı.'
  };

  return {
    stockId: row.id,
    stockCode: code,
    productName: row.productName,
    anaDepoQty: row.anaDepoQty,
    anaGrup: resolved.anaGrup,
    kategori: resolved.kategori,
    altKategori: resolved.altKategori,
    variantNote: resolved.variantNote,
    confidenceBand: resolved.confidenceBand,
    reviewNote: resolved.reviewNote
  };
}

export function classifyPortPilatesBatch(rows: PiPortCsvRowInput[]): PiPortClassification[] {
  return rows.map(classifyPortPilatesItem);
}

export function summarizePortTaxonomy(items: PiPortClassification[]): PiPortSummaryRow[] {
  const groups = new Map<
    string,
    { anaGrup: string; kategori: string; count: number; stocked: number; negative: number; altCounts: Map<string, number> }
  >();

  for (const r of items) {
    const key = `${r.anaGrup}||${r.kategori}`;
    const entry = groups.get(key) ?? {
      anaGrup: r.anaGrup,
      kategori: r.kategori,
      count: 0,
      stocked: 0,
      negative: 0,
      altCounts: new Map<string, number>()
    };
    entry.count++;
    if (r.anaDepoQty !== 0) entry.stocked++;
    if (r.anaDepoQty < 0) entry.negative++;
    entry.altCounts.set(r.altKategori, (entry.altCounts.get(r.altKategori) ?? 0) + 1);
    groups.set(key, entry);
  }

  return Array.from(groups.values())
    .map(g => ({
      anaGrup: g.anaGrup,
      kategori: g.kategori,
      altKategoriSummary: Array.from(g.altCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([ak, c]) => `${ak} (${c})`)
        .join(' / '),
      itemCount: g.count,
      stockedCount: g.stocked,
      negativeCount: g.negative
    }))
    .sort((a, b) => b.itemCount - a.itemCount);
}

export function buildPortDeepBreakdown(items: PiPortClassification[]): PiPortDeepBreakdownRow[] {
  const buckets = new Map<string, { anaGrup: string; kategori: string; altKategori: string; count: number; sample: string }>();
  for (const r of items) {
    const key = `${r.anaGrup}||${r.kategori}||${r.altKategori}`;
    const entry = buckets.get(key) ?? {
      anaGrup: r.anaGrup,
      kategori: r.kategori,
      altKategori: r.altKategori,
      count: 0,
      sample: r.productName
    };
    entry.count++;
    buckets.set(key, entry);
  }
  return Array.from(buckets.values())
    .map(b => ({
      anaGrup: b.anaGrup,
      kategori: b.kategori,
      altKategori: b.altKategori,
      itemCount: b.count,
      sampleProduct: b.sample
    }))
    .sort((a, b) => b.itemCount - a.itemCount);
}
