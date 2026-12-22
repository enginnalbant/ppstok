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
  top_directories: { path: string; parent: string | null; children: string[]; file_count: number; subtree_file_count?: number; total_lines: number; subtree_lines?: number; modules: string[]; languages: string[]; subtree_languages?: string[] }[];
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
  return value.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/İ/g, 'i')
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c');
}

const tokenizeQuery = (q: string): string[] =>
  foldTr(q).split(/[^a-z0-9_/-]+/).filter(t => t.length >= 2 && !STOP_WORDS.has(t));

const scoreText = (haystack: string, tokens: string[]): number => {
  const norm = foldTr(haystack);
  return tokens.reduce((s, t) => s + (norm === t ? 6 : norm.includes(t) ? 3 : 0), 0);
};

let cachedPromise: Promise<RepoTreeIndexBundle | null> | null = null;
export function resetRepoTreeIndexCache(): void { cachedPromise = null; }

export function loadRepoTreeIndex(url = '/assets/ai/repo-tree-index.json'): Promise<RepoTreeIndexBundle | null> {
  if (typeof fetch !== 'function') return Promise.resolve(null);
  return (cachedPromise ??= fetch(url).then(r => (r.ok ? (r.json() as Promise<RepoTreeIndexBundle>) : null)).catch(() => null));
}

function pickDiverseFiles(items: RepoTreeIndexBundle['files'], limit: number): RepoTreeIndexBundle['files'] {
  const buckets = new Map<string, RepoTreeIndexBundle['files']>();
  for (const f of items) buckets.set(f.m, [...(buckets.get(f.m) || []), f]);
  const out: RepoTreeIndexBundle['files'] = [];
  for (let round = 0; out.length < limit; round++) {
    let added = false;
    for (const arr of buckets.values()) {
      if (round < arr.length && out.length < limit) { out.push(arr[round]); added = true; }
    }
    if (!added) break;
  }
  return out;
}

export function queryRepoTreeIndex(bundle: RepoTreeIndexBundle, query: string): RepoTreeQueryResult {
  const tokens = tokenizeQuery(query);
  const rank = <T>(items: T[], fn: (x: T) => string, limit: number): T[] => tokens.length === 0
    ? items.slice(0, limit)
    : items.map(item => ({ item, score: scoreText(fn(item), tokens) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map(x => x.item);
  const isOverview = tokens.length === 0;
  return {
    query,
    tokens,
    matchedDirs: isOverview
      ? bundle.top_directories.filter(d => d.path === '.' || !d.path.includes('/')).slice(0, 12)
      : rank(bundle.top_directories, d => `${d.path} ${d.modules.join(' ')} ${d.languages.join(' ')}`, 10),
    matchedModules: rank(bundle.modules, m => `${m.name} ${m.services.join(' ')}`, 10),
    matchedDocs: isOverview
      ? bundle.docs.filter(d => /(^docs\/README\.md$|README\.md$)/.test(d.path)).slice(0, 6)
      : rank(bundle.docs, d => `${d.path} ${d.group} ${d.title}`, 10),
    matchedFiles: isOverview ? [] : pickDiverseFiles(rank(bundle.files, f => `${f.p} ${f.m} ${f.l} ${f.g} ${f.s || ''}`, 40), 10),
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
  const lines = [`Depo Ağacı İndeksi: ${res.summary.total_directories} dizin, ${res.summary.total_files} dosya, ${res.summary.total_docs} doküman ve ${totalEdges} tipli graf kenarı tarandı.`];
  if (!isOverview && res.matchedModules.length > 0) lines.push(`Modüller: ${res.matchedModules.slice(0, 5).map(m => `${m.name} (${m.files} dosya, ${m.tests} test)`).join(', ')}.`);
  if (res.matchedDocs.length > 0) lines.push(`İlgili Dokümanlar: ${res.matchedDocs.slice(0, 4).map(d => `${d.path} (${d.title})`).join(' | ')}.`);
  if (res.matchedEdges.length > 0) lines.push(`Öne Çıkan İlişkiler: ${res.matchedEdges.slice(0, 4).map(e => `${e.from} → ${e.to} (${e.count})`).join(', ')}.`);
  const table: AiTablePayload | undefined = !isOverview && res.matchedFiles.length > 0
    ? { title: 'Eşleşen Depo Dosyaları', columns: ['Dosya Yolu', 'Modül', 'Katman', 'Dil', 'Satır'], numericCols: [4], rows: res.matchedFiles.map(f => [f.p, f.m, f.l, f.g, f.n]) }
    : res.matchedDirs.length > 0
      ? { title: 'Klasör Ağacı Özeti', columns: ['Dizin', 'Dosya', 'Satır', 'Diller'], numericCols: [1, 2], rows: res.matchedDirs.map(d => [d.path === '.' ? './' : `${d.path}/`, d.subtree_file_count ?? d.file_count, d.subtree_lines ?? d.total_lines, (d.subtree_languages ?? d.languages).slice(0, 3).join(', ')]) }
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
