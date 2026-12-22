/**
 * Full-Tree Repository Index & Typed Knowledge Graph Generator for AI Assistant & Agents.
 * Outputs:
 *   - docs/codebase/indexes/tree-index.json
 *   - docs/codebase/indexes/tree-graph.json
 *   - docs/codebase/indexes/ai-assistant-context.json
 *   - src/assets/ai/repo-tree-index.json (compact runtime bundle for Angular AI Assistant)
 *   - docs/codebase/graphs/REPOSITORY_TREE_GRAPH.md
 *   - docs/codebase/AI_ASSISTANT_INDEX.md
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

function extractSummary(root, file) {
  if (!['markdown', 'python', 'rust', 'typescript'].includes(file.language)) return '';
  try {
    const raw = readFileSync(resolve(root, file.path), 'utf8').slice(0, 800);
    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (file.language === 'markdown') {
      const stripped = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
      const mdLines = stripped.split(/\r?\n/).map(l => l.trim()).filter(l => l && l !== '---');
      const h = mdLines.find(l => l.startsWith('#'));
      return h ? h.replace(/^#+\s*/, '').slice(0, 120) : (mdLines[0] || '').slice(0, 100);
    }
    if (file.language === 'python') {
      const doc = lines.find(l => l.startsWith('"""') || l.startsWith('#'));
      return doc ? doc.replace(/^("""|#)\s*/, '').replace(/"""$/, '').slice(0, 120) : '';
    }
    if (file.language === 'rust') {
      const doc = lines.find(l => l.startsWith('//!') || l.startsWith('///'));
      return doc ? doc.replace(/^\/\/[!\/]\s*/, '').slice(0, 120) : '';
    }
    return '';
  } catch {
    return '';
  }
}

function buildDirectoryStats(files) {
  const dirs = new Map();
  const ensure = dirPath => {
    if (!dirs.has(dirPath)) {
      dirs.set(dirPath, {
        path: dirPath,
        parent: dirPath === '.' ? null : (dirname(dirPath) === '.' ? '.' : dirname(dirPath)),
        children: new Set(),
        file_count: 0,
        subtree_file_count: 0,
        total_lines: 0,
        subtree_lines: 0,
        total_bytes: 0,
        modules: new Set(),
        languages: new Set(),
        subtree_languages: new Set()
      });
    }
    return dirs.get(dirPath);
  };
  ensure('.');

  for (const f of files) {
    const parts = f.path.split('/');
    let cur = '.';
    ensure('.').subtree_file_count++;
    ensure('.').subtree_lines += f.lines || 0;
    ensure('.').subtree_languages.add(f.language);
    for (let i = 0; i < parts.length - 1; i++) {
      const next = cur === '.' ? parts[i] : `${cur}/${parts[i]}`;
      ensure(cur).children.add(next);
      cur = next;
      const nd = ensure(cur);
      nd.subtree_file_count++;
      nd.subtree_lines += f.lines || 0;
      nd.subtree_languages.add(f.language);
    }
    const d = ensure(cur);
    d.file_count++;
    d.total_lines += f.lines || 0;
    d.total_bytes += f.size_bytes || 0;
    d.modules.add(f.module);
    d.languages.add(f.language);
  }

  return [...dirs.values()]
    .map(d => ({
      path: d.path,
      parent: d.parent,
      children: [...d.children].sort(),
      file_count: d.file_count,
      subtree_file_count: d.subtree_file_count,
      total_lines: d.total_lines,
      subtree_lines: d.subtree_lines,
      total_bytes: d.total_bytes,
      modules: [...d.modules].sort(),
      languages: [...d.languages].sort(),
      subtree_languages: [...d.subtree_languages].sort()
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

function buildTypedGraph(dirs, files, staticEdges, testFiles) {
  const nodes = [];
  const edges = [];
  const nodeIds = new Set();
  const addNode = (id, kind, label, meta = {}) => {
    if (nodeIds.has(id)) return;
    nodeIds.add(id);
    nodes.push({ id, kind, label, ...meta });
  };

  for (const d of dirs) {
    const id = `dir:${d.path}`;
    addNode(id, 'directory', d.path === '.' ? 'ppstok/' : `${d.path}/`, { files: d.file_count, lines: d.total_lines });
    if (d.parent) edges.push({ from: `dir:${d.parent}`, to: id, relation: 'CONTAINS' });
  }

  const modMap = new Map();
  for (const f of files) {
    const fid = `file:${f.path}`;
    const nodeKind =
      f.layer === 'design-reference'
        ? 'reference'
        : f.layer === 'documentation'
          ? 'doc'
          : f.layer === 'container'
            ? 'container'
            : f.layer === 'database-schema'
              ? 'schema'
              : 'file';
    addNode(fid, nodeKind, f.name, { module: f.module, layer: f.layer, language: f.language, lines: f.lines });
    edges.push({ from: `dir:${f.directory}`, to: fid, relation: 'CONTAINS' });

    const mid = `module:${f.module}`;
    if (!modMap.has(mid)) {
      modMap.set(mid, true);
      addNode(mid, 'module', f.module);
    }
    const modRel =
      f.layer === 'design-reference'
        ? 'REFERENCES'
        : f.layer === 'documentation'
          ? 'DOCUMENTS'
          : f.layer === 'container'
            ? 'CONFIGURES'
            : 'BELONGS_TO';
    edges.push({ from: fid, to: mid, relation: modRel });
  }

  for (const e of staticEdges) {
    edges.push({ from: `file:${e.from}`, to: `file:${e.to}`, relation: 'IMPORTS' });
  }

  for (const t of testFiles) {
    for (const m of t.tested_modules || []) {
      edges.push({ from: `file:${t.file}`, to: `module:${m}`, relation: 'TESTS' });
    }
  }

  return { nodes, edges };
}

function buildMermaidTreeDoc(dirs, files, graph, meta) {
  const topDirs = dirs.filter(d => d.path !== '.' && !d.path.includes('/')).sort((a, b) => a.path.localeCompare(b.path));
  const subCounts = p => files.filter(f => f.path.startsWith(`${p}/`)).length;
  const relCounts = {};
  for (const e of graph.edges) relCounts[e.relation] = (relCounts[e.relation] || 0) + 1;

  const treeLines = ['flowchart LR', '  ROOT["ppstok/ (Repository Root)"]'];
  for (const d of topDirs) {
    const safe = `D_${d.path.replace(/[^a-zA-Z0-9]/g, '_')}`;
    treeLines.push(`  ROOT --> ${safe}["${d.path}/ (${subCounts(d.path)} indexed)"]`);
  }

  return `# Repository Full-Tree & AI Knowledge Graph

> Auto-generated on \`${meta.generated_at}\` (commit \`${meta.git_commit}\`). Do not hand-edit.

## 1. Repository Root Tree

\`\`\`mermaid
${treeLines.join('\n')}
\`\`\`

## 2. Typed Graph Statistics

| Relation | Edge Count |
|---|---:|
${Object.entries(relCounts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| \`${k}\` | ${v} |`).join('\n')}

- **Total Graph Nodes:** ${graph.nodes.length}
- **Total Graph Edges:** ${graph.edges.length}

## 3. Cross-Layer Architecture Flow

\`\`\`mermaid
flowchart TD
  UI["src/app/features/ (Angular 21 UI)"] --> CORE["src/app/core/ (Domain, Auth, Outbox, WASM)"]
  CORE --> MODELS["src/app/models/ (Shared Contracts)"]
  CORE --> WASM["rust/crates/siparis-wasm (WASM Engine)"]
  CORE -.-> PY_AI["services/ai-service (LLM Streaming / SDK)"]
  CORE -.-> RS_AI["rust/crates/ai-platform-api (Gateway, RAG, RBAC)"]
  CORE -.-> RS_GRAPH["rust/crates/graph-service (Knowledge Graph)"]
  CORE -.-> RS_EW["rust/crates/event-worker (Outbox Relay & DLQ)"]
  RS_EW --> DB["database/ & backend/db/ (PostgreSQL Schemas)"]
  DOCS["docs/ (ADR, Security, Runbooks, Reports, Frontend Design)"] -.-> UI
  DOCS -.-> CORE
  DOCS -.-> RS_AI
  REFS["references/frontend-design/ (6 Pinned Submodules)"] -.-> DOCS
\`\`\`
`;
}

export function generateTreeIndexAndGraph(root, outDir, payload) {
  const indexDir = join(outDir, 'indexes');
  const graphDir = join(outDir, 'graphs');
  mkdirSync(indexDir, { recursive: true });
  mkdirSync(graphDir, { recursive: true });

  const enrichedFiles = payload.files.files.map(f => ({
    ...f,
    summary: extractSummary(root, f)
  }));
  const dirs = buildDirectoryStats(enrichedFiles);
  const graph = buildTypedGraph(dirs, enrichedFiles, payload.dependencies.static_edges, payload.tests.test_files);

  const docsCatalog = enrichedFiles
    .filter(f => f.language === 'markdown')
    .map(f => ({ path: f.path, group: f.module, title: f.summary || f.name, lines: f.lines }));

  const treeIndex = {
    meta: payload.meta,
    summary: {
      total_directories: dirs.length,
      total_files: enrichedFiles.length,
      total_docs: docsCatalog.length,
      by_language: payload.files.summary.by_language
    },
    directories: dirs,
    docs: docsCatalog,
    files: enrichedFiles.map(f => ({
      path: f.path, dir: f.directory, module: f.module, layer: f.layer,
      lang: f.language, lines: f.lines, summary: f.summary || undefined
    }))
  };

  const treeGraph = {
    meta: payload.meta,
    summary: { total_nodes: graph.nodes.length, total_edges: graph.edges.length },
    nodes: graph.nodes,
    edges: graph.edges
  };

  const modSummaries = payload.modules.modules.map(m => ({
    name: m.name,
    files: m.file_count,
    services: m.services.slice(0, 6),
    tests: m.test_files.length
  }));

  const governanceRules = [
    'Layer boundaries: models -> none; core -> models; features -> core & models (never app.ts).',
    'Effective line limits: UI/utils/models <= 150, services/logic/DB/Rust/Python <= 200, tests <= 250.',
    'Zero silent except/pass blocks in Python services; 0 circular dependencies.',
    'Frontend design references live in pinned submodules under references/frontend-design/ and are never vendored into runtime.',
    'Refresh index after edits: bun run index:build && bun run index:check.'
  ];
  const topDirectories = dirs.filter(d => d.path === '.' || !d.path.includes('/') || d.path.split('/').length === 2 || d.path.startsWith('references/frontend-design/') && d.path.split('/').length === 3);
  const relationsSummary = graph.edges.reduce((acc, e) => { acc[e.relation] = (acc[e.relation] || 0) + 1; return acc; }, {});

  const aiContext = {
    schema_version: '2.0.0',
    generated_at: payload.meta.generated_at,
    git_commit: payload.meta.git_commit,
    summary: treeIndex.summary,
    governance_rules: governanceRules,
    modules: modSummaries,
    docs: docsCatalog,
    top_directories: topDirectories,
    relations_summary: relationsSummary,
    sample_edges: payload.dependencies.module_edges.slice(0, 60),
    files: enrichedFiles.map(f => ({
      p: f.path,
      m: f.module,
      l: f.layer,
      g: f.language,
      n: f.lines,
      s: f.summary ? f.summary.slice(0, 80) : undefined
    }))
  };

  const firstPartyFiles = enrichedFiles.filter(f => !f.path.startsWith('references/'));
  const firstPartyDocs = docsCatalog.filter(d => !d.path.startsWith('references/'));
  const runtimeAiContext = {
    ...aiContext,
    docs: firstPartyDocs,
    files: firstPartyFiles.map(f => ({
      p: f.path,
      m: f.module,
      l: f.layer,
      g: f.language,
      n: f.lines,
      s: f.summary ? f.summary.slice(0, 80) : undefined
    }))
  };

  writeFileSync(join(indexDir, 'tree-index.json'), JSON.stringify(treeIndex, null, 2));
  writeFileSync(join(indexDir, 'tree-graph.json'), JSON.stringify(treeGraph));
  writeFileSync(join(indexDir, 'ai-assistant-context.json'), JSON.stringify(aiContext));
  writeFileSync(join(graphDir, 'REPOSITORY_TREE_GRAPH.md'), buildMermaidTreeDoc(dirs, enrichedFiles, graph, payload.meta));

  const runtimeAssetDir = resolve(root, 'src/assets/ai');
  if (!existsSync(runtimeAssetDir)) mkdirSync(runtimeAssetDir, { recursive: true });
  writeFileSync(join(runtimeAssetDir, 'repo-tree-index.json'), JSON.stringify(runtimeAiContext));

  const guideMd = `# AI Assistant Repository Tree Index & Graph Guide

- \`docs/codebase/indexes/tree-index.json\` — Full nested directory & file tree (${dirs.length} dirs, ${enrichedFiles.length} files, ${docsCatalog.length} docs).
- \`docs/codebase/indexes/tree-graph.json\` — Typed directed graph (${graph.nodes.length} nodes, ${graph.edges.length} edges: \`CONTAINS\`, \`BELONGS_TO\`, \`IMPORTS\`, \`DOCUMENTS\`, \`REFERENCES\`, \`TESTS\`, \`CONFIGURES\`).
- \`docs/codebase/indexes/ai-assistant-context.json\` — Complete AI context pack; first-party subset synced to \`src/assets/ai/repo-tree-index.json\` for the built-in Angular AI Assistant.
- \`docs/codebase/graphs/REPOSITORY_TREE_GRAPH.md\` — Mermaid architecture & folder tree graph.

## CLI Navigation Commands
\`\`\`bash
bun run index:query -- tree [prefix]
bun run index:query -- docs [term]
bun run index:query -- graph <term>
bun run index:query -- ai-context [term]
\`\`\`
`;
  writeFileSync(join(outDir, 'AI_ASSISTANT_INDEX.md'), guideMd);
}
