#!/usr/bin/env node
/**
 * Stage A Repository Hygiene & Supply-Chain Gate (Docs 11 & 16).
 * Checks:
 *   1. Single canonical JS lockfile (`bun.lock` only; no competing npm/yarn/pnpm lockfiles).
 *   2. No server-only packages (`pg`, `drizzle-orm`, `drizzle-kit`, `firebase-admin`, `dotenv`, `@types/pg`) in root package.json.
 *   3. No tracked `.env`, private keys, SQLite/DB artifacts, or service-account JSONs.
 *   4. Every Dockerfile defines a non-root `USER`.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const errors = [];

// 1. Canonical lockfile check
if (!existsSync(join(ROOT, 'bun.lock'))) errors.push('Missing canonical bun.lock');
for (const bad of ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml']) {
  if (existsSync(join(ROOT, bad))) errors.push(`Competing lockfile present: ${bad}`);
}

// 2. Server-only & non-Angular runtime deps isolated from root frontend manifest
const rootPkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const allRootDeps = { ...(rootPkg.dependencies || {}), ...(rootPkg.devDependencies || {}) };
for (const dep of ['pg', '@types/pg', 'drizzle-orm', 'drizzle-kit', 'firebase-admin', 'dotenv', 'react', 'react-dom', 'next']) {
  if (dep in allRootDeps) errors.push(`Forbidden server-only or non-Angular runtime dependency in root package.json: ${dep}`);
}

// 3. Tracked sensitive/binary artifact scan
const tracked = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
const forbiddenRe = /(^|\/)\.env($|\.(?!example$))|\.(pem|key|p12|sqlite|sqlite3|db)$|credentials.*\.json$/i;
for (const f of tracked) {
  if (forbiddenRe.test(f)) errors.push(`Forbidden tracked file: ${f}`);
}

// 4. Non-root USER check across Dockerfiles
const dockerfiles = tracked.filter(f => f === 'Dockerfile' || f.endsWith('/Dockerfile'));
for (const df of dockerfiles) {
  const raw = readFileSync(join(ROOT, df), 'utf8');
  if (!/^\s*USER\s+(?!root\b)\S+/m.test(raw)) {
    errors.push(`Dockerfile missing non-root USER instruction: ${df}`);
  }
}

console.log('=== REPOSITORY HYGIENE & SUPPLY-CHAIN GATE (Docs 11 & 16) ===');
console.log(`Tracked files checked : ${tracked.length}`);
console.log(`Dockerfiles checked   : ${dockerfiles.length}`);
console.log(`Violations            : ${errors.length}`);

if (errors.length > 0) {
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('PASS: Repository hygiene, lockfile purity, dep isolation, and container non-root checks passed.');
