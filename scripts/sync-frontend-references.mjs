#!/usr/bin/env node
/**
 * Frontend Design Reference Submodule Validator & Repair Script.
 * Contract: 01-reference-repository-integration.md §3-§6.
 *
 * Usage:
 *   node scripts/sync-frontend-references.mjs             # Validate pinned SHAs & worktrees
 *   node scripts/sync-frontend-references.mjs --repair    # Run git submodule sync + update --init --recursive (never --remote)
 *   node scripts/sync-frontend-references.mjs --index     # Also run index:full && index:check after validation
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const ALLOWLIST_PREFIX = 'references/frontend-design/';
const MANIFEST_PATH = resolve(ROOT, 'docs/frontend-design/reference-manifest.json');
const GITMODULES_PATH = resolve(ROOT, '.gitmodules');

export function parseGitmodules(raw) {
  const entries = [];
  let current = null;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    const header = /^\[submodule\s+"([^"]+)"\]$/.exec(trimmed);
    if (header) {
      current = { name: header[1], path: '', url: '', branch: '' };
      entries.push(current);
      continue;
    }
    if (!current || !trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (key === 'path') current.path = val;
    if (key === 'url') current.url = val;
    if (key === 'branch') current.branch = val;
  }
  return entries;
}

export function parseSubmoduleStatus(raw) {
  return raw
    .split(/\r?\n/)
    .filter(line => line.trim().length > 0)
    .map(line => {
      const marker = line[0];
      const rest = line.slice(1).trim();
      const parts = rest.split(/\s+/);
      return {
        marker,
        sha: parts[0] || '',
        path: parts[1] || '',
        describe: parts.slice(2).join(' ')
      };
    });
}

function runGit(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function main() {
  const args = new Set(process.argv.slice(2));
  const shouldRepair = args.has('--repair');
  const shouldIndex = args.has('--index');
  const errors = [];

  if (!existsSync(MANIFEST_PATH)) {
    console.error('FAIL: Missing docs/frontend-design/reference-manifest.json');
    process.exit(1);
  }
  if (!existsSync(GITMODULES_PATH)) {
    console.error('FAIL: Missing .gitmodules');
    process.exit(1);
  }

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  const repos = Array.isArray(manifest.repositories) ? manifest.repositories : [];
  if (repos.length !== 6) {
    errors.push(`Expected 6 pinned repositories in reference-manifest.json, found ${repos.length}`);
  }

  if (shouldRepair) {
    console.log('Repairing submodules via pinned checkout (no --remote)...');
    runGit(['submodule', 'sync', '--recursive']);
    runGit(['submodule', 'update', '--init', '--recursive']);
  }

  const gitmodules = parseGitmodules(readFileSync(GITMODULES_PATH, 'utf8'));
  const gmByPath = new Map(gitmodules.map(g => [g.path, g]));

  for (const gm of gitmodules) {
    if (!gm.path.startsWith(ALLOWLIST_PREFIX) || gm.path.includes('..')) {
      errors.push(`Submodule path escapes allowlisted root (${ALLOWLIST_PREFIX}): ${gm.path}`);
    }
    if (!gm.url.startsWith('https://')) {
      errors.push(`Submodule URL must use canonical HTTPS: ${gm.path} -> ${gm.url}`);
    }
  }

  for (const repo of repos) {
    const gm = gmByPath.get(repo.path);
    if (!gm) {
      errors.push(`Missing .gitmodules declaration for ${repo.path}`);
    } else if (gm.url !== repo.url) {
      errors.push(`URL mismatch for ${repo.path}: .gitmodules=${gm.url} manifest=${repo.url}`);
    }

    const fullPath = resolve(ROOT, repo.path);
    if (!existsSync(fullPath)) {
      errors.push(`Missing submodule worktree directory: ${repo.path} (run --repair or git submodule update --init --recursive)`);
      continue;
    }
    if (!statSync(fullPath).isDirectory()) {
      errors.push(`Expected directory for submodule ${repo.path}`);
      continue;
    }
    const entries = readdirSync(fullPath);
    if (entries.length === 0) {
      errors.push(`Uninitialized empty submodule directory: ${repo.path} (distinct from valid populated checkout)`);
      continue;
    }
    if (!existsSync(resolve(fullPath, '.git'))) {
      errors.push(`Submodule directory lacks .git gitlink metadata: ${repo.path}`);
    }
  }

  const statusRaw = runGit(['submodule', 'status', '--recursive']);
  const statusRows = parseSubmoduleStatus(statusRaw);
  const statusByPath = new Map(statusRows.map(s => [s.path, s]));

  for (const row of statusRows) {
    if (!row.path.startsWith(ALLOWLIST_PREFIX) || row.path.includes('..')) {
      errors.push(`Recursive submodule escapes allowlisted root: ${row.path}`);
    }
    if (['-', '+', 'U'].includes(row.marker)) {
      errors.push(`Invalid submodule status marker '${row.marker}' on ${row.path} (${row.sha}); resolve or re-pin.`);
    }
  }

  console.log('=== FRONTEND DESIGN REFERENCE SUBMODULES ===');
  for (const repo of repos) {
    const row = statusByPath.get(repo.path);
    if (!row) {
      errors.push(`Submodule missing from git submodule status --recursive: ${repo.path}`);
      continue;
    }
    if (row.sha !== repo.commit) {
      errors.push(`Pinned SHA mismatch for ${repo.id}: checked-out=${row.sha}, manifest=${repo.commit}`);
    }
    console.log(`  [${row.sha === repo.commit && row.marker === ' ' ? 'OK' : 'ERR'}] ${repo.id.padEnd(20)} ${row.sha} (${repo.branch}) -> ${repo.path}`);
  }

  if (errors.length > 0) {
    console.error(`\nFAIL: ${errors.length} frontend reference synchronization issue(s):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(`PASS: All ${repos.length} frontend design reference submodules match pinned SHAs cleanly.`);

  if (shouldIndex) {
    console.log('\nRunning full codebase index rebuild and freshness verification...');
    execFileSync(process.execPath, ['scripts/indexer/index.mjs', '--full'], { cwd: ROOT, stdio: 'inherit' });
    execFileSync(process.execPath, ['scripts/run-rust-cli.mjs', 'index-check'], { cwd: ROOT, stdio: 'inherit' });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
