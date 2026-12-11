#!/usr/bin/env node
/**
 * Runs the native Rust `siparis-cli` governance binary, auto-building if needed,
 * with a clean fallback to legacy JS scripts only when Cargo is unavailable.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const cliBin = resolve(process.cwd(), process.platform === 'win32' ? 'target/release/siparis-cli.exe' : 'target/release/siparis-cli');
const args = process.argv.slice(2);

function runFallback() {
  const [cmd, ...rest] = args;
  if (cmd === 'arch-check') {
    const r = spawnSync('node', ['scripts/check-architecture.mjs'], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  if (cmd === 'index-check') {
    const r = spawnSync('node', ['scripts/indexer/index.mjs', '--check'], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  if (cmd === 'index-query') {
    const r = spawnSync('node', ['scripts/indexer/query.mjs', ...rest], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  console.error('Rust CLI binary unavailable and no JS fallback exists for:', cmd);
  process.exit(1);
}

if (!existsSync(cliBin)) {
  const build = spawnSync('cargo', ['build', '-p', 'siparis-cli', '--release'], { stdio: 'inherit' });
  if (build.status !== 0 || !existsSync(cliBin)) {
    runFallback();
  }
}

const result = spawnSync(cliBin, args, { stdio: 'inherit' });
process.exit(result.status ?? 1);
