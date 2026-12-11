import type { StockWizardParsedItem } from '../../../core/import-export/stock-wizard-analyzer.utils';

export type MissingGroupMode = 'name' | 'code';

export interface MissingStockGroup {
  id: string;
  key: string;
  label: string;
  mode: MissingGroupMode;
  items: StockWizardParsedItem[];
  selectedCount: number;
  totalQty: number;
  isSingletonBucket?: boolean;
}

const STOP_PREFIXES = new Set(['VE', 'ILE', 'İLE', 'ICIN', 'İÇİN', 'TIPI', 'TİPİ', 'NO', 'NR']);

function tokenizeName(name: string): { raw: string[]; norm: string[] } {
  const parts = (name || '').trim().replace(/[()[\]{},;:/\\|+]+/g, ' ').split(/\s+/).filter(Boolean);
  const raw: string[] = [];
  const norm: string[] = [];
  for (const part of parts) {
    const clean = part.replace(/^[-._]+|[-._]+$/g, '');
    const up = clean.toLocaleUpperCase('tr-TR');
    if (up) { raw.push(clean); norm.push(up); }
  }
  return { raw, norm };
}

function commonLeadingWords(items: StockWizardParsedItem[]): string {
  if (items.length === 0) return '';
  const tok = items.map(i => tokenizeName(i.productName));
  const first = tok[0];
  if (first.norm.length === 0) return '';
  const out: string[] = [];
  const limit = Math.min(3, ...tok.map(t => t.norm.length));
  for (let i = 0; i < limit && tok.every(t => t.norm[i] === first.norm[i]); i++) out.push(first.raw[i]);
  while (out.length > 1 && STOP_PREFIXES.has(out[out.length - 1].toLocaleUpperCase('tr-TR'))) out.pop();
  return out.join(' ');
}

function commonCharPrefix(values: string[]): string {
  if (values.length < 2) return values[0] || '';
  let prefix = values[0];
  for (let i = 1; i < values.length; i++) {
    let len = 0;
    const lim = Math.min(prefix.length, values[i].length);
    while (len < lim && prefix[len].toLocaleUpperCase('tr-TR') === values[i][len].toLocaleUpperCase('tr-TR')) len++;
    prefix = prefix.slice(0, len);
    if (prefix.length < 4) return '';
  }
  return prefix.trim().replace(/[-_./\s]+$/g, '');
}

function bucketPush<T>(map: Map<string, T[]>, key: string, value: T): void {
  const list = map.get(key);
  if (list) list.push(value); else map.set(key, [value]);
}

function extractCodeGroupKey(code: string, twoSegCounts: Map<string, number>): string {
  const clean = (code || '').trim().toLocaleUpperCase('tr-TR');
  if (!clean) return 'KODSUZ';
  const segs = clean.split(/[-_./\s]+/).filter(Boolean);
  if (segs.length >= 2) {
    const twoSeg = `${segs[0]}-${segs[1]}`;
    if ((twoSegCounts.get(twoSeg) || 0) >= 2 && !/^\d+$/.test(segs[1])) return twoSeg;
    return segs[0];
  }
  const alphaLead = /^([A-ZÇĞİÖŞÜ]{2,6})\d/.exec(clean);
  if (alphaLead) return alphaLead[1];
  return /^\d{4,}$/.test(clean) ? `${clean.slice(0, 3)}***` : clean.slice(0, Math.min(4, clean.length));
}

function groupByNamePrefix(items: StockWizardParsedItem[]): MissingStockGroup[] {
  const twoWord = new Map<string, StockWizardParsedItem[]>();
  for (const item of items) {
    const { norm } = tokenizeName(item.productName);
    if (norm.length >= 2) bucketPush(twoWord, `${norm[0]} ${norm[1]}`, item);
  }
  const assigned = new Set<StockWizardParsedItem>();
  const rawGroups: { key: string; label: string; items: StockWizardParsedItem[] }[] = [];
  for (const [k2, bucket] of twoWord.entries()) {
    if (bucket.length >= 2) {
      bucket.forEach(i => assigned.add(i));
      rawGroups.push({ key: `name:${k2}`, label: commonLeadingWords(bucket) || k2, items: bucket });
    }
  }
  const oneWord = new Map<string, StockWizardParsedItem[]>();
  for (const item of items) {
    if (!assigned.has(item)) bucketPush(oneWord, tokenizeName(item.productName).norm[0] || 'DİĞER', item);
  }
  const singletons: StockWizardParsedItem[] = [];
  for (const [k1, bucket] of oneWord.entries()) {
    if (bucket.length >= 2) rawGroups.push({ key: `name:${k1}`, label: commonLeadingWords(bucket) || k1, items: bucket });
    else singletons.push(...bucket);
  }
  const stemUsed = new Set<StockWizardParsedItem>();
  const stems = new Map<string, StockWizardParsedItem[]>();
  for (const item of singletons) {
    const w = tokenizeName(item.productName).norm[0] || '';
    if (w.length >= 4) bucketPush(stems, w.slice(0, 4), item);
  }
  for (const [stem, bucket] of stems.entries()) {
    if (bucket.length >= 2) {
      bucket.forEach(i => stemUsed.add(i));
      const shared = commonCharPrefix(bucket.map(b => tokenizeName(b.productName).raw[0] || b.productName));
      rawGroups.push({ key: `stem:${stem}`, label: `${shared || stem}* (Benzer Başlangıç)`, items: bucket });
    }
  }
  const trueSingletons = singletons.filter(i => !stemUsed.has(i));
  const finalized = rawGroups.map(g => toGroup(g.key, g.label, 'name', g.items, false))
    .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label, 'tr-TR'));
  if (trueSingletons.length >= 2) {
    finalized.push(toGroup('name:__singletons__', 'Diğer / Tekil Ürünler', 'name', trueSingletons, true));
  } else if (trueSingletons.length === 1) {
    const only = trueSingletons[0];
    finalized.push(toGroup(`name:single:${only.productCode}`, tokenizeName(only.productName).raw[0] || only.productName, 'name', [only], false));
  }
  return finalized;
}

function groupByCodePrefix(items: StockWizardParsedItem[]): MissingStockGroup[] {
  const twoSegCounts = new Map<string, number>();
  for (const item of items) {
    const segs = (item.productCode || '').trim().toLocaleUpperCase('tr-TR').split(/[-_./\s]+/).filter(Boolean);
    if (segs.length >= 2) twoSegCounts.set(`${segs[0]}-${segs[1]}`, (twoSegCounts.get(`${segs[0]}-${segs[1]}`) || 0) + 1);
  }
  const map = new Map<string, StockWizardParsedItem[]>();
  for (const item of items) bucketPush(map, extractCodeGroupKey(item.productCode, twoSegCounts), item);
  return [...map.entries()]
    .map(([key, bucket]) => toGroup(`code:${key}`, `${key} Serisi`, 'code', [...bucket].sort((a, b) => a.productCode.localeCompare(b.productCode, 'tr-TR')), false))
    .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label, 'tr-TR'));
}

function toGroup(id: string, label: string, mode: MissingGroupMode, items: StockWizardParsedItem[], isSingletonBucket: boolean): MissingStockGroup {
  const sorted = mode === 'name' ? [...items].sort((a, b) => a.productName.localeCompare(b.productName, 'tr-TR')) : items;
  return {
    id, key: id, label, mode, items: sorted, isSingletonBucket,
    selectedCount: sorted.filter(i => i.selectedToAdd === true).length,
    totalQty: sorted.reduce((sum, i) => sum + (Number(i.newQty) || 0), 0)
  };
}

export function groupMissingWizardItems(items: StockWizardParsedItem[], mode: MissingGroupMode): MissingStockGroup[] {
  const unmatched = items.filter(i => !i.found);
  return unmatched.length === 0 ? [] : (mode === 'code' ? groupByCodePrefix(unmatched) : groupByNamePrefix(unmatched));
}
