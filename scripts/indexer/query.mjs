#!/usr/bin/env node
/**
 * CLI Search & Impact Navigation Tool for docs/codebase/indexes/.
 * Usage:
 *   npm run index:query -- search <term>
 *   npm run index:query -- file <term>
 *   npm run index:query -- symbol <name>
 *   npm run index:query -- deps <file-or-module>
 *   npm run index:query -- impact <file-or-module>
 *   npm run index:query -- module <name>
 *   npm run index:query -- db <term>
 *   npm run index:query -- api <term>
 *   npm run index:query -- tests <term>
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const INDEX_DIR = resolve(process.cwd(), 'docs/codebase/indexes');
const load = name => JSON.parse(readFileSync(resolve(INDEX_DIR, `${name}.json`), 'utf8'));

const [cmd, ...rest] = process.argv.slice(2);
const query = rest.join(' ').toLowerCase().trim();

if (!cmd) {
  console.log('Usage: npm run index:query -- <search|file|symbol|deps|impact|module|db|api|tests> <term>');
  process.exit(0);
}

if (cmd === 'file') {
  const { files } = load('files');
  const hits = files.filter(f => f.path.toLowerCase().includes(query) || f.module.toLowerCase().includes(query));
  console.log(`Files matching "${query}" (${hits.length}):`);
  for (const f of hits.slice(0, 30)) {
    console.log(`  ${f.path} [${f.module} | ${f.layer} | ${f.lines}L]`);
  }
} else if (cmd === 'symbol') {
  const { symbols } = load('symbols');
  const hits = symbols.filter(s => s.symbol.toLowerCase().includes(query));
  console.log(`Symbols matching "${query}" (${hits.length}):`);
  for (const s of hits.slice(0, 30)) {
    console.log(`  ${s.symbol} (${s.type}) -> ${s.file}:L${s.start_line}-L${s.end_line} [${s.module}]`);
  }
} else if (cmd === 'deps') {
  const { static_edges } = load('dependencies');
  const hits = static_edges.filter(e => e.from.toLowerCase().includes(query));
  console.log(`Outgoing static dependencies for "${query}" (${hits.length}):`);
  for (const e of hits.slice(0, 30)) console.log(`  ${e.from} -> ${e.to}`);
} else if (cmd === 'impact') {
  const { static_edges } = load('dependencies');
  const { test_files } = load('tests');
  const incoming = static_edges.filter(e => e.to.toLowerCase().includes(query));
  const relatedTests = test_files.filter(t => t.tested_files.some(f => f.toLowerCase().includes(query)) || t.tested_modules.some(m => m.toLowerCase().includes(query)));
  console.log(`Impact analysis for "${query}":`);
  console.log(`  Affected dependents (${incoming.length}):`);
  for (const e of incoming.slice(0, 30)) console.log(`    <- ${e.from} (imports ${e.to})`);
  console.log(`  Related tests (${relatedTests.length}):`);
  for (const t of relatedTests) console.log(`    * ${t.file} (${t.cases.length} cases)`);
} else if (cmd === 'module') {
  const { modules } = load('modules');
  const hits = modules.filter(m => m.name.toLowerCase().includes(query));
  for (const m of hits) {
    console.log(`Module: ${m.name} (${m.file_count} files)`);
    console.log(`  Services   : ${m.services.join(', ') || 'none'}`);
    console.log(`  Logic/Utils: ${m.logic_files.join(', ') || 'none'}`);
    console.log(`  Tests      : ${m.test_files.join(', ') || 'none'}`);
  }
} else if (cmd === 'db') {
  const db = load('database');
  const cols = db.collections.filter(c => c.name.toLowerCase().includes(query));
  const mods = db.models.filter(m => m.symbol.toLowerCase().includes(query));
  console.log(`Collections (${cols.length}):`);
  for (const c of cols) console.log(`  ${c.name} -> ${c.referenced_in.join(', ')}`);
  console.log(`Models (${mods.length}):`);
  for (const m of mods) console.log(`  ${m.symbol} -> ${m.file}:L${m.start_line}-L${m.end_line}`);
} else if (cmd === 'api') {
  const apis = load('apis');
  const wasm = apis.wasm_exports.filter(w => w.symbol.toLowerCase().includes(query));
  const fs = apis.firestore_methods.filter(m => m.symbol.toLowerCase().includes(query));
  console.log(`WASM Exports (${wasm.length}):`);
  for (const w of wasm) console.log(`  ${w.symbol} -> ${w.file}:L${w.start_line}`);
  console.log(`Firestore Db Methods (${fs.length}):`);
  for (const m of fs) console.log(`  Db.${m.symbol} -> ${m.file}:L${m.start_line}`);
} else if (cmd === 'tests') {
  const { test_files } = load('tests');
  const hits = test_files.filter(
    t => t.file.toLowerCase().includes(query) || t.tested_modules.some(m => m.toLowerCase().includes(query))
  );
  console.log(`Tests matching "${query}" (${hits.length}):`);
  for (const t of hits) console.log(`  ${t.file} [${t.framework}] (${t.cases.length} cases)`);
} else if (cmd === 'tree') {
  const ti = load('tree-index');
  const hits = ti.directories.filter(d => !query || d.path.toLowerCase().includes(query));
  console.log(`Directories (${hits.length}/${ti.summary.total_directories}) | Total files=${ti.summary.total_files}:`);
  for (const d of hits.slice(0, 45)) {
    console.log(`  ${d.path === '.' ? 'ppstok/' : d.path + '/'} (${d.file_count} files, ${d.total_lines}L) [${d.languages.join(',')}]`);
  }
} else if (cmd === 'docs') {
  const ti = load('tree-index');
  const hits = ti.docs.filter(d => !query || d.path.toLowerCase().includes(query) || d.title.toLowerCase().includes(query) || d.group.toLowerCase().includes(query));
  console.log(`Markdown docs matching "${query}" (${hits.length}/${ti.summary.total_docs}):`);
  for (const d of hits.slice(0, 40)) {
    console.log(`  ${d.path} [${d.group}] — ${d.title}`);
  }
} else if (cmd === 'graph') {
  const tg = load('tree-graph');
  const hits = tg.edges.filter(e => e.from.toLowerCase().includes(query) || e.to.toLowerCase().includes(query));
  console.log(`Graph edges matching "${query}" (${hits.length}/${tg.summary.total_edges}):`);
  for (const e of hits.slice(0, 40)) console.log(`  ${e.from} --[${e.relation}]--> ${e.to}`);
} else if (cmd === 'ai-context') {
  const ctx = load('ai-assistant-context');
  const matchingFiles = query ? ctx.files.filter(f => f.p.toLowerCase().includes(query) || f.m.toLowerCase().includes(query) || (f.s || '').toLowerCase().includes(query)).slice(0, 20) : ctx.files.slice(0, 20);
  const matchingDocs = query ? ctx.docs.filter(d => d.path.toLowerCase().includes(query) || d.title.toLowerCase().includes(query)).slice(0, 15) : ctx.docs.slice(0, 15);
  console.log(JSON.stringify({ summary: ctx.summary, governance_rules: ctx.governance_rules, relations_summary: ctx.relations_summary, docs: matchingDocs, files: matchingFiles }, null, 2));
} else {
  const { files } = load('files');
  const { symbols } = load('symbols');
  const fileHits = files.filter(f => f.path.toLowerCase().includes(query) || f.module.toLowerCase().includes(query)).slice(0, 15);
  const symHits = symbols.filter(s => s.symbol.toLowerCase().includes(query)).slice(0, 15);
  console.log(`Search "${query}" -> ${fileHits.length} files, ${symHits.length} symbols (showing top 15 each):`);
  for (const f of fileHits) console.log(`  [FILE] ${f.path} (${f.module}, ${f.lines}L)`);
  for (const s of symHits) console.log(`  [SYM ] ${s.symbol} (${s.type}) -> ${s.file}:L${s.start_line}-L${s.end_line}`);
}
