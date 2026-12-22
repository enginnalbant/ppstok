#!/usr/bin/env node
/**
 * Deterministic Software Bill of Materials (SBOM) Inventory Generator (Doc 16).
 * Reads root package.json, backend/package.json, Python requirements.txt files,
 * and Rust workspace crates, outputting docs/reports/sbom-inventory.json with SHA-256 digests.
 */
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const sha256 = raw => createHash('sha256').update(raw).digest('hex');

function readJson(rel) {
  const full = join(ROOT, rel);
  const raw = readFileSync(full, 'utf8');
  return { data: JSON.parse(raw), sha256: sha256(raw) };
}

function parseRequirements(rel) {
  const full = join(ROOT, rel);
  if (!existsSync(full)) return [];
  return readFileSync(full, 'utf8')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'))
    .map(spec => ({ source: rel, spec }));
}

const gitCommit = execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
const rootPkg = readJson('package.json');
const backendPkg = readJson('backend/package.json');
const lockHash = sha256(readFileSync(join(ROOT, 'bun.lock')));
const cargoToml = readFileSync(join(ROOT, 'Cargo.toml'), 'utf8');
const rustMembers = [...cargoToml.matchAll(/"(rust\/crates\/[^"]+)"/g)].map(m => m[1]);

const sbom = {
  schema: 'ppstok-sbom-inventory/v1',
  generated_at: new Date().toISOString(),
  git_commit: gitCommit,
  lockfile: { path: 'bun.lock', package_manager: rootPkg.data.packageManager, sha256: lockHash },
  frontend_dependencies: rootPkg.data.dependencies || {},
  frontend_dev_dependencies: rootPkg.data.devDependencies || {},
  backend_isolated_dependencies: backendPkg.data.dependencies || {},
  backend_isolated_dev_dependencies: backendPkg.data.devDependencies || {},
  python_requirements: [
    ...parseRequirements('services/ai-service/requirements.txt'),
    ...parseRequirements('services/graph-service/requirements.txt'),
    ...parseRequirements('services/event-worker/requirements.txt')
  ],
  rust_workspace_crates: rustMembers
};

const outDir = join(ROOT, 'docs/reports');
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, 'sbom-inventory.json');
writeFileSync(outPath, `${JSON.stringify(sbom, null, 2)}\n`);
console.log(`SBOM generated: docs/reports/sbom-inventory.json (commit=${gitCommit}, frontend=${Object.keys(sbom.frontend_dependencies).length}, backend=${Object.keys(sbom.backend_isolated_dependencies).length}, py=${sbom.python_requirements.length}, rust=${sbom.rust_workspace_crates.length})`);
