import type { AiKpiItem, AiTablePayload } from '../../../models';
import type { BiAnalysisResult } from './ai-bi-analyzers.utils';

export interface RepoTreeIndexBundle {
  schema_version: string;
  generated_at: string;
  git_commit: string;
  summary: { total_directories: number; total_files: number; total_docs: number; by_language: Record<string, number> };
  governance_rules: string[];
  modules: { name: string; files: number; services: string[]; tests: number }[];
  docs: { path: string; group: string; title: string; lines: number }[];
  top_directories: { path: string; parent: string | null; children: string[]; file_count: number; total_lines: number; modules: string[]; languages: string[] }[];
  relations_summary: Record<string, number>;
  sample_edges: { from: string; to: string; count: number }[];
  files: { p: string; m: string; l: string; g: string; n: number; s?: string }[];
}

export interface RepoTreeQueryResult {
  query: string;
  tokens: string[];
  matchedDirs: RepoTreeIndexBundle['top_directories'];
  matchedModules: RepoTreeIndexBundle['modules'];
  matchedDocs: RepoTreeIndexBundle['docs'];
  matchedFiles: RepoTreeIndexBundle['files'];
  matchedEdges: RepoTreeIndexBundle['sample_edges'];
  summary: RepoTreeIndexBundle['summary'];
  relationsSummary: Record<string, number>;
  governanceRules: string[];
}

const STOP_WORDS = new Set([
  've', 'ile', 'icin', 'bir', 'bu', 'su', 'ne', 'nerede', 'hangi', 'dosyada', 'goster', 'listele', 'ozetle',
  'raporla', 'proje', 'klasor', 'dizin', 'dosya', 'agac', 'agaci', 'agacini', 'yapi', 'yapisi', 'yapisini',
  'harita', 'haritasi', 'haritasini', 'iliski', 'iliskileri', 'iliskilerini', 'dokuman', 'dokumanlari',
  'servis', 'servisleri', 'tabani', 'kod', 'var', 'nedir', 'nasil'
]);

export function foldTr(value: string): string {
  return value.toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/İ/g, 'i').replace(/ğ/g, 'g')
    .replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c');
}

function tokenizeQuery(query: string): string[] {
  return foldTr(query).split(/[^a-z0-9_/-]+/).filter(t => t.length >= 2 && !STOP_WORDS.has(t));
}

function scoreText(haystack: string, tokens: string[]): number {
  const norm = foldTr(haystack);
  return tokens.reduce((s, t) => s + (norm === t ? 6 : norm.includes(t) ? 3 : 0), 0);
}

let cachedPromise: Promise<RepoTreeIndexBundle | null> | null = null;
export function resetRepoTreeIndexCache(): void { cachedPromise = null; }

export function loadRepoTreeIndex(url = '/assets/ai/repo-tree-index.json'): Promise<RepoTreeIndexBundle | null> {
  if (typeof fetch !== 'function') return Promise.resolve(null);
  if (!cachedPromise) {
    cachedPromise = fetch(url)
      .then(res => (res.ok ? (res.json() as Promise<RepoTreeIndexBundle>) : null))
      .catch(() => null);
  }
  return cachedPromise;
}

function pickDiverseFiles(items: RepoTreeIndexBundle['files'], limit: number): RepoTreeIndexBundle['files'] {
  const out: RepoTreeIndexBundle['files'] = [];
  const used = new Set<string>();
  const buckets = new Map<string, RepoTreeIndexBundle['files']>();
  for (const f of items) {
    const arr = buckets.get(f.m) || [];
    arr.push(f);
    buckets.set(f.m, arr);
  }
  let round = 0;
  while (out.length < limit && out.length < items.length) {
    let added = false;
    for (const arr of buckets.values()) {
      if (round < arr.length && out.length < limit && !used.has(arr[round].p)) {
        out.push(arr[round]);
        used.add(arr[round].p);
        added = true;
      }
    }
    if (!added) break;
    round++;
  }
  return out;
}

export function queryRepoTreeIndex(bundle: RepoTreeIndexBundle, query: string): RepoTreeQueryResult {
  const tokens = tokenizeQuery(query);
  const rank = <T>(items: T[], textFn: (item: T) => string, limit: number): T[] => {
    if (tokens.length === 0) return items.slice(0, limit);
    return items.map(item => ({ item, score: scoreText(textFn(item), tokens) }))
      .filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map(x => x.item);
  };
  const rankedFiles = tokens.length === 0 ? [] : rank(bundle.files, f => `${f.p} ${f.m} ${f.l} ${f.g} ${f.s || ''}`, 40);
  const rootFirstDirs = tokens.length === 0
    ? [...bundle.top_directories].filter(d => d.path === '.' || !d.path.includes('/')).slice(0, 12)
    : rank(bundle.top_directories, d => `${d.path} ${d.modules.join(' ')} ${d.languages.join(' ')}`, 10);
  const topDocs = tokens.length === 0
    ? bundle.docs.filter(d => /(^docs\/README\.md$|README\.md$)/.test(d.path)).slice(0, 6)
    : rank(bundle.docs, d => `${d.path} ${d.group} ${d.title}`, 10);
  return {
    query,
    tokens,
    matchedDirs: rootFirstDirs,
    matchedModules: rank(bundle.modules, m => `${m.name} ${m.services.join(' ')}`, 10),
    matchedDocs: topDocs,
    matchedFiles: pickDiverseFiles(rankedFiles, 10),
    matchedEdges: rank(bundle.sample_edges, e => `${e.from} ${e.to}`, 8),
    summary: bundle.summary,
    relationsSummary: bundle.relations_summary,
    governanceRules: bundle.governance_rules
  };
}

export function formatRepoTreeAnswer(res: RepoTreeQueryResult): BiAnalysisResult {
  const isOverview = res.tokens.length === 0;
  const totalEdges = Object.values(res.relationsSummary).reduce((a, b) => a + b, 0);
  const kpis: AiKpiItem[] = [
    { label: 'Dizin', value: String(res.summary.total_directories), tone: 'neutral' },
    { label: 'İndeksli Dosya', value: String(res.summary.total_files), tone: 'positive' },
    { label: 'Doküman (.md/.mdc)', value: String(res.summary.total_docs), tone: 'neutral' },
    { label: 'Graf Kenarı', value: String(totalEdges), tone: 'neutral' }
  ];
  const lines: string[] = [
    `Depo Ağacı İndeksi: ${res.summary.total_directories} dizin, ${res.summary.total_files} dosya, ${res.summary.total_docs} doküman ve ${totalEdges} tipli graf kenarı tarandı.`
  ];
  if (!isOverview && res.matchedModules.length > 0) {
    lines.push(`Modüller: ${res.matchedModules.slice(0, 5).map(m => `${m.name} (${m.files} dosya, ${m.tests} test)`).join(', ')}.`);
  }
  if (res.matchedDocs.length > 0) {
    lines.push(`İlgili Dokümanlar: ${res.matchedDocs.slice(0, 4).map(d => `${d.path} (${d.title})`).join(' | ')}.`);
  }
  if (res.matchedEdges.length > 0) {
    lines.push(`Öne Çıkan İlişkiler: ${res.matchedEdges.slice(0, 4).map(e => `${e.from} → ${e.to} (${e.count})`).join(', ')}.`);
  }
  if (isOverview || (res.matchedFiles.length === 0 && res.matchedDocs.length === 0)) {
    const rootChildren = res.matchedDirs.slice(0, 8).map(d => d.path === '.' ? 'ppstok/' : `${d.path}/ (${d.file_count})`).join(', ');
    if (rootChildren) lines.push(`Dizin Özeti: ${rootChildren}.`);
  }
  const table: AiTablePayload | undefined = res.matchedFiles.length > 0 && !isOverview
    ? { title: 'Eşleşen Depo Dosyaları', columns: ['Dosya Yolu', 'Modül', 'Katman', 'Dil', 'Satır'], numericCols: [4], rows: res.matchedFiles.slice(0, 10).map(f => [f.p, f.m, f.l, f.g, f.n]) }
    : res.matchedDirs.length > 0
      ? { title: 'Klasör Ağacı Özeti', columns: ['Dizin', 'Dosya', 'Satır', 'Diller'], numericCols: [1, 2], rows: res.matchedDirs.slice(0, 10).map(d => [d.path === '.' ? './' : `${d.path}/`, d.file_count, d.total_lines, d.languages.slice(0, 3).join(', ')]) }
      : undefined;
  return {
    content: lines.join('\n\n'),
    steps: [
      { index: 1, toolName: 'repo_tree_index', label: 'Depo ağacı indeksi (/assets/ai/repo-tree-index.json) yüklendi', status: 'done', durationMs: 6 },
      { index: 2, toolName: 'repo_tree_graph', label: `Graf sorgusu tamamlandı (${res.matchedFiles.length} dosya, ${res.matchedDocs.length} doküman)`, status: 'done', durationMs: 4 }
    ],
    kpis,
    table,
    citations: ['docs/codebase/indexes/tree-index.json', 'docs/codebase/indexes/tree-graph.json', 'docs/codebase/graphs/REPOSITORY_TREE_GRAPH.md']
  };
}

export function runRepoTreeBiAnalysis(query: string, bundle: RepoTreeIndexBundle | null): BiAnalysisResult {
  if (!bundle) {
    return {
      content: 'Depo ağacı indeksi (/assets/ai/repo-tree-index.json) şu anda yüklenemedi. İndeksi yenilemek için `bun run index:full && bun run build` çalıştırın.',
      steps: [{ index: 1, toolName: 'repo_tree_index', label: 'İndeks dosyasına erişilemedi', status: 'error', durationMs: 2 }],
      kpis: [],
      citations: ['docs/codebase/AI_ASSISTANT_INDEX.md']
    };
  }
  return formatRepoTreeAnswer(queryRepoTreeIndex(bundle, query));
}
