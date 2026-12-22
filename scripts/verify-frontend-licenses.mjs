#!/usr/bin/env node
/**
 * Frontend License, Attribution, Asset & Zero-React Runtime Policy Gate.
 * Contract: 00-program-charter.md §2/§7, 02-license-and-attribution-policy.md §2-§7.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = process.cwd();
const ALLOWED_SPDX = new Set([
  'MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'OFL-1.1', 'CC0-1.0', 'BlueOak-1.0.0'
]);
const FORBIDDEN_FRONTEND_RUNTIMES = ['react', 'react-dom', 'next', '@radix-ui/react-dialog', '@radix-ui/react-popover'];
const EXCLUDED_LIQUIDGL_ASSETS = [
  'Sir_D_Evils.mp3',
  'NATE08 - Primrose (feat. Naisha).mp3',
  'QZB_Antidote_feat_Blocksberg.mp3',
  'Tentendo & Annalisa Fernandez - Give It Up.mp3',
  'NeueHaasDisplayBold.woff2',
  'NeueHaasDisplayLight.woff2',
  'NeueHaasDisplayMedium.woff2',
  'NeueHaasDisplayRoman.woff2',
  'PPSupplyMono-Regular.woff2',
  'liquidGL-v3-Promo.mp4'
];
const REQUIRED_TR_GLYPHS = ['Ç', 'ç', 'Ğ', 'ğ', 'İ', 'ı', 'Ö', 'ö', 'Ş', 'ş', 'Ü', 'ü'];

function walkFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

function main() {
  const errors = [];
  const manifestPath = resolve(ROOT, 'docs/frontend-design/reference-manifest.json');
  const graphPath = resolve(ROOT, 'docs/frontend-design/reference-graph.json');
  const noticesPath = resolve(ROOT, 'docs/frontend-design/THIRD_PARTY_NOTICES.md');
  const catalogPath = resolve(ROOT, 'docs/frontend-design/REFERENCE_CATALOG.md');
  const workflowPath = resolve(ROOT, 'docs/frontend-design/AI_DESIGN_WORKFLOW.md');
  const fontManifestPath = resolve(ROOT, 'src/assets/fonts/font-manifest.json');

  for (const [label, p] of [
    ['reference-manifest.json', manifestPath],
    ['reference-graph.json', graphPath],
    ['THIRD_PARTY_NOTICES.md', noticesPath],
    ['REFERENCE_CATALOG.md', catalogPath],
    ['AI_DESIGN_WORKFLOW.md', workflowPath],
    ['font-manifest.json', fontManifestPath]
  ]) {
    if (!existsSync(p)) errors.push(`Missing required governance artifact: ${label}`);
  }

  if (errors.length === 0) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const graph = JSON.parse(readFileSync(graphPath, 'utf8'));
    const notices = readFileSync(noticesPath, 'utf8');
    const fontManifest = JSON.parse(readFileSync(fontManifestPath, 'utf8'));

    // 1. Notice & graph parity with all 6 pinned commits
    for (const repo of manifest.repositories || []) {
      if (!notices.includes(repo.commit)) {
        errors.push(`THIRD_PARTY_NOTICES.md missing pinned SHA for ${repo.id}: ${repo.commit}`);
      }
      const hasNode = (graph.nodes || []).some(n => n.kind === 'repository' && n.commit === repo.commit && n.path === repo.path);
      if (!hasNode) {
        errors.push(`reference-graph.json missing matching repository node for ${repo.id}`);
      }
    }
    if (!notices.includes('references/hig/') || !notices.includes('NOT MIT-licensed')) {
      errors.push('THIRD_PARTY_NOTICES.md must explicitly record non-MIT exclusion for apple-design-skill/references/hig/');
    }
    if (!notices.includes('Exclusion of Assets') || !notices.includes('liquidGL/LICENSE')) {
      errors.push('THIRD_PARTY_NOTICES.md must explicitly record liquidGL assets/ exclusion');
    }
    if (!/not.*officially.*endorsed by Apple/i.test(notices)) {
      errors.push('THIRD_PARTY_NOTICES.md must include Apple non-endorsement disclaimer');
    }

    // 2. Font manifest & Turkish glyph compliance
    const glyphs = fontManifest?.localeCoverage?.requiredTurkishGlyphs || [];
    for (const g of REQUIRED_TR_GLYPHS) {
      if (!glyphs.includes(g)) errors.push(`font-manifest.json missing Turkish glyph coverage entry: ${g}`);
    }
    const families = new Set((fontManifest.fonts || []).map(f => f.family));
    for (const reqFam of ['Inter', 'JetBrains Mono', 'Material Icons']) {
      if (!families.has(reqFam)) errors.push(`font-manifest.json missing active font family: ${reqFam}`);
    }
    for (const f of fontManifest.fonts || []) {
      if (!f.license || !/(OFL-1\.1|Apache-2\.0|MIT)/i.test(f.license)) {
        errors.push(`font-manifest.json entry lacks approved license: ${f.family}`);
      }
    }
  }

  // 3. Zero React / Next.js runtime in root package.json + SPDX license audit
  const rootPkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
  const allDeps = { ...(rootPkg.dependencies || {}), ...(rootPkg.devDependencies || {}) };
  for (const forbidden of FORBIDDEN_FRONTEND_RUNTIMES) {
    if (forbidden in allDeps) {
      errors.push(`Forbidden non-Angular frontend runtime dependency in root package.json: ${forbidden}`);
    }
  }

  let auditedDeps = 0;
  for (const depName of Object.keys(allDeps).sort()) {
    const depPkgPath = resolve(ROOT, 'node_modules', depName, 'package.json');
    if (!existsSync(depPkgPath)) continue;
    auditedDeps++;
    const depPkg = JSON.parse(readFileSync(depPkgPath, 'utf8'));
    const spdx = typeof depPkg.license === 'string' ? depPkg.license : (depPkg.license?.type || 'UNKNOWN');
    if (!ALLOWED_SPDX.has(spdx)) {
      errors.push(`Unapproved license '${spdx}' on installed root dependency '${depName}'`);
    }
  }

  // 4. Verify references/frontend-design is NOT vendored into Angular build/typecheck config
  for (const cfgFile of ['angular.json', 'tsconfig.app.json']) {
    const raw = readFileSync(resolve(ROOT, cfgFile), 'utf8');
    if (raw.includes('references/frontend-design')) {
      errors.push(`${cfgFile} must not include references/frontend-design in runtime compilation or assets`);
    }
  }

  // 5. Scan src/ and public/ for copied liquidGL excluded demo assets
  const runtimeFiles = [...walkFiles(resolve(ROOT, 'src')), ...walkFiles(resolve(ROOT, 'public'))];
  for (const file of runtimeFiles) {
    const rel = relative(ROOT, file).replace(/\\/g, '/');
    for (const excluded of EXCLUDED_LIQUIDGL_ASSETS) {
      if (rel.endsWith(excluded)) {
        errors.push(`Excluded liquidGL demo asset copied into runtime tree: ${rel}`);
      }
    }
  }

  // 6. Verify no reproduced Apple HIG pages were copied into docs/ or src/
  const higDir = resolve(ROOT, 'references/frontend-design/apple-design-skill/references/hig');
  if (existsSync(higDir)) {
    const higBasenames = new Set(readdirSync(higDir).filter(f => f.endsWith('.md')));
    const docsFiles = walkFiles(resolve(ROOT, 'docs')).filter(p => !relative(ROOT, p).replace(/\\/g, '/').startsWith('docs/codebase/'));
    for (const df of [...docsFiles, ...runtimeFiles]) {
      const rel = relative(ROOT, df).replace(/\\/g, '/');
      const base = rel.split('/').pop() || '';
      if (higBasenames.has(base) && !rel.startsWith('references/')) {
        const snippet = readFileSync(df, 'utf8').slice(0, 600);
        if (/developer\.apple\.com\/design\/human-interface-guidelines/i.test(snippet) && /##\s+Best practices/i.test(snippet)) {
          errors.push(`Potential verbatim Apple HIG file copied outside submodule: ${rel}`);
        }
      }
    }
  }

  console.log('=== FRONTEND LICENSE, ASSET & ZERO-REACT GOVERNANCE GATE ===');
  console.log(`Root dependencies audited : ${auditedDeps}`);
  console.log(`Runtime files scanned     : ${runtimeFiles.length}`);
  console.log(`Violations                : ${errors.length}`);

  if (errors.length > 0) {
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log('PASS: Frontend notices, font manifest, zero-React boundary, SPDX licenses, and excluded-asset checks passed.');
}

main();
