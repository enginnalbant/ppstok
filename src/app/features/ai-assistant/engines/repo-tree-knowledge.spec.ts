import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { classifyBusinessIntent, QUICK_OPERATIONAL_PROMPTS } from './ai-intent-router.utils';
import {
  formatRepoTreeAnswer,
  queryRepoTreeIndex,
  type RepoTreeIndexBundle,
  runRepoTreeBiAnalysis
} from './repo-tree-knowledge.utils';

const MOCK_BUNDLE: RepoTreeIndexBundle = {
  schema_version: '2.0.0',
  generated_at: '2026-12-21T00:00:00.000Z',
  git_commit: 'abc1234',
  summary: {
    total_directories: 12,
    total_files: 1117,
    total_docs: 51,
    by_language: { typescript: 613, rust: 98, python: 55, markdown: 51 }
  },
  governance_rules: ['Layer boundaries strictly enforced'],
  modules: [
    { name: 'rust/graph-service', files: 6, services: [], tests: 1 },
    { name: 'services/ai-service', files: 30, services: [], tests: 2 },
    { name: 'docs/security', files: 2, services: [], tests: 0 }
  ],
  docs: [
    { path: 'docs/security/SECURITY_SPEC.md', group: 'docs/security', title: 'Firestore Security Specification', lines: 120 },
    { path: 'docs/adr/ADR-005-rust-consolidation.md', group: 'docs/adr', title: 'Rust Backend Consolidation', lines: 80 }
  ],
  top_directories: [
    { path: '.', parent: null, children: ['docs', 'rust', 'services', 'src'], file_count: 20, total_lines: 1200, modules: ['root-config'], languages: ['json', 'markdown'] },
    { path: 'rust/crates', parent: 'rust', children: ['rust/crates/graph-service'], file_count: 98, total_lines: 6400, modules: ['rust/graph-service'], languages: ['rust', 'toml'] },
    { path: 'docs/security', parent: 'docs', children: [], file_count: 2, total_lines: 140, modules: ['docs/security'], languages: ['markdown'] }
  ],
  relations_summary: { IMPORTS: 2140, CONTAINS: 1300, DOCUMENTS: 51 },
  sample_edges: [
    { from: 'features/ai-assistant', to: 'core/state', count: 14 },
    { from: 'services/ai-service', to: 'database/ai', count: 3 }
  ],
  files: [
    { p: 'rust/crates/graph-service/src/main.rs', m: 'rust/graph-service', l: 'rust-wasm-engine', g: 'rust', n: 120, s: 'Axum graph HTTP server' },
    { p: 'rust/crates/graph-service/src/router.rs', m: 'rust/graph-service', l: 'rust-wasm-engine', g: 'rust', n: 110, s: 'Router' },
    { p: 'services/graph-service/api/main.py', m: 'services/graph-service', l: 'python-service', g: 'python', n: 90, s: 'FastAPI graph server' },
    { p: 'services/ai-service/api/main.py', m: 'services/ai-service', l: 'python-service', g: 'python', n: 140, s: 'FastAPI AI streaming service' },
    { p: 'docs/security/SECURITY_SPEC.md', m: 'docs/security', l: 'documentation', g: 'markdown', n: 120, s: 'Firestore Security Specification' }
  ]
};

describe('repo-tree-knowledge engine & intent routing', () => {
  it('routes folder tree, docs, crate, service, and graph questions to repo_architecture', () => {
    assert.equal(classifyBusinessIntent('Proje klasör ağacını ve doküman haritasını göster'), 'repo_architecture');
    assert.equal(classifyBusinessIntent('graph-service hangi dosyada?'), 'repo_architecture');
    assert.equal(classifyBusinessIntent('Rust crate yapısını özetle'), 'repo_architecture');
    assert.equal(classifyBusinessIntent('Python servisleri nerede'), 'repo_architecture');
    assert.equal(classifyBusinessIntent('ADR dokümantasyonunu listele'), 'repo_architecture');
    assert.equal(QUICK_OPERATIONAL_PROMPTS.some(p => classifyBusinessIntent(p) === 'repo_architecture'), true);
  });

  it('keeps business ERP queries and document uploads away from repo_architecture', () => {
    assert.equal(classifyBusinessIntent('Kritik stok seviyesinin altındaki ürünleri analiz et'), 'stock_critical');
    assert.equal(classifyBusinessIntent('Tedarikçi dokümanı ekledim, teklifleri karşılaştır'), 'quotes_compare');
    assert.equal(classifyBusinessIntent('Fason işlerin son durumunu raporla'), 'fason_status');
    assert.equal(classifyBusinessIntent('Cari hesap bakiyelerini göster'), 'cari_balance');
  });

  it('matches Turkish folded queries against modules, docs, files, and edges with module diversity', () => {
    const res = queryRepoTreeIndex(MOCK_BUNDLE, 'güvenlik security');
    assert.equal(res.matchedDocs[0]?.path, 'docs/security/SECURITY_SPEC.md');
    assert.equal(res.matchedModules.some(m => m.name === 'docs/security'), true);

    const rustRes = queryRepoTreeIndex(MOCK_BUNDLE, 'graph-service hangi dosyada?');
    const modules = new Set(rustRes.matchedFiles.map(f => f.m));
    assert.equal(modules.has('rust/graph-service'), true);
    assert.equal(modules.has('services/graph-service'), true);

    const answer = formatRepoTreeAnswer(rustRes);
    assert.equal(answer.kpis.some(k => k.label === 'İndeksli Dosya' && k.value === '1117'), true);
    assert.equal(answer.table?.title, 'Eşleşen Depo Dosyaları');
    assert.equal(answer.citations.includes('docs/codebase/indexes/tree-index.json'), true);
  });

  it('returns an honest overview for the Turkish quick prompt and graceful offline fallback', () => {
    const overview = runRepoTreeBiAnalysis('Proje klasör ağacını, doküman haritasını ve servis ilişkilerini göster', MOCK_BUNDLE);
    assert.equal(overview.table?.title, 'Klasör Ağacı Özeti');
    assert.match(overview.content, /1117 dosya/);

    const offline = runRepoTreeBiAnalysis('proje klasör ağacı', null);
    assert.equal(offline.steps[0]?.status, 'error');
    assert.match(offline.content, /yüklenemedi/);
  });
});
