#!/usr/bin/env node
/**
 * Initialize PPSTOK's pinned frontend design references and synchronize
 * the source/tree/graph index. This deliberately does not update upstream SHAs.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const manifestPath = resolve(ROOT, 'docs/frontend-design/reference-manifest.json');
if (!existsSync(manifestPath)) {
  console.error('Reference manifest not found. Run this command from the PPSTOK repository root.');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const run = (command, args) => execFileSync(command, args, { cwd: ROOT, stdio: 'inherit' });

run('git', ['submodule', 'sync', '--recursive']);
run('git', ['submodule', 'update', '--init', '--recursive']);

const status = execFileSync('git', ['submodule', 'status', '--recursive'], { cwd: ROOT, encoding: 'utf8' });
const lines = status.split(/\r?\n/).filter(Boolean);
const failures = lines.filter(line => /^[+-U]/.test(line));
if (failures.length) {
  console.error('Submodule checkout does not match the pinned gitlinks:');
  for (const line of failures) console.error(`  ${line}`);
  process.exit(1);
}

for (const source of manifest.repositories) {
  const line = lines.find(row => row.trim().endsWith(source.path));
  if (!line || !line.trim().startsWith(source.commit)) {
    console.error(`Pinned revision mismatch for ${source.id}. Expected ${source.commit} at ${source.path}`);
    process.exit(1);
  }
}

run('bun', ['run', 'index:full']);
run('bun', ['run', 'index:check']);
console.log('Frontend reference checkout and PPSTOK index/graph synchronization passed.');
