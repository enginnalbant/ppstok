#!/usr/bin/env node
/**
 * Python Services & Deployment Governance Gate.
 * Enforces effective line limits, forbids silent `except: pass` blocks,
 * and asserts all Python + Rust service Dockerfiles exist.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SERVICE_DIRS = ['services/ai-service', 'services/graph-service', 'services/event-worker'];
const REQUIRED_DOCKERFILES = [
  'services/ai-service/Dockerfile',
  'services/graph-service/Dockerfile',
  'services/event-worker/Dockerfile',
  'rust/crates/graph-service/Dockerfile',
  'rust/crates/event-worker/Dockerfile',
  'rust/crates/ai-platform-api/Dockerfile'
];

function walkPy(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === '__pycache__' || name.startsWith('.')) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkPy(full, out);
    else if (name.endsWith('.py')) out.push(full);
  }
  return out;
}

function countEffectiveLines(text) {
  return text.split(/\r?\n/).filter(l => {
    const t = l.trim();
    return t.length > 0 && !t.startsWith('#');
  }).length;
}

const violations = [];
let filesChecked = 0;

for (const df of REQUIRED_DOCKERFILES) {
  if (!existsSync(join(ROOT, df))) {
    violations.push(`Missing Dockerfile: ${df}`);
  }
}

for (const svc of SERVICE_DIRS) {
  for (const file of walkPy(join(ROOT, svc))) {
    filesChecked++;
    const rel = relative(ROOT, file);
    const src = readFileSync(file, 'utf8');
    const eff = countEffectiveLines(src);
    const isTest = rel.includes('/tests/');
    const limit = isTest ? 250 : 200;
    if (eff > limit) {
      violations.push(`Size limit exceeded (${eff} > ${limit}): ${rel}`);
    }
    if (!isTest && /except(?:\s+Exception)?\s*:\s*\n\s*pass\b/.test(src)) {
      violations.push(`Silent except/pass forbidden: ${rel}`);
    }
  }
}

console.log('=== PYTHON SERVICES & DOCKERFILE GOVERNANCE ===');
console.log(`Python files checked : ${filesChecked}`);
console.log(`Dockerfiles checked  : ${REQUIRED_DOCKERFILES.length}`);
console.log(`Violations           : ${violations.length}`);

if (violations.length > 0) {
  for (const v of violations) console.error(`FAIL: ${v}`);
  process.exit(1);
}

console.log('PASS: All Python services comply with size limits, no silent except/pass, and all 6 Dockerfiles exist.');
