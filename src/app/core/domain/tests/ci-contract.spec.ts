import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

describe('CI, Lockfile & Vercel Deployment Contract', () => {
  it('enforces bun.lock as the single package lockfile', () => {
    assert.equal(existsSync('bun.lock'), true, 'bun.lock must exist');
    assert.equal(existsSync('package-lock.json'), false, 'package-lock.json must not coexist with bun.lock');
    assert.equal(existsSync('pnpm-lock.yaml'), false, 'pnpm-lock.yaml must not coexist with bun.lock');
    assert.equal(existsSync('yarn.lock'), false, 'yarn.lock must not coexist with bun.lock');

    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    assert.ok(String(pkg.packageManager || '').startsWith('bun@'), 'packageManager must pin bun');
    assert.ok(pkg.scripts['test:ci'], 'test:ci zero-test gate script must be defined');
    assert.ok(pkg.scripts['verify:wasm'], 'verify:wasm smoke script must be defined');
  });

  it('aligns GitHub Actions CI with bun.lock, WASM smoke, and zero-test gate', () => {
    const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
    assert.ok(ci.includes('bun install --frozen-lockfile'), 'CI must install via bun --frozen-lockfile');
    assert.equal(ci.includes('npm ci'), false, 'CI must not call npm ci without package-lock.json');
    assert.ok(ci.includes('bun run verify:wasm'), 'CI must run real WASM smoke verification');
    assert.ok(ci.includes('bun run test:ci'), 'CI must run zero-test-gated test runner');
    assert.ok(ci.includes('dist/index.html'), 'CI must verify production dist/index.html artifact');
  });

  it('configures Vercel for Bun, dist output, and scoped CSP without unsafe-eval or https wildcard', () => {
    const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
    assert.equal(vercel.installCommand, 'bun install --frozen-lockfile');
    assert.equal(vercel.buildCommand, 'bun run build');
    assert.equal(vercel.outputDirectory, 'dist');

    const cspHeader = vercel.headers
      .flatMap((h: { headers: { key: string; value: string }[] }) => h.headers)
      .find((x: { key: string }) => x.key === 'Content-Security-Policy');
    assert.ok(cspHeader, 'Content-Security-Policy header must exist');
    assert.ok(cspHeader.value.includes('https://cdn.jsdelivr.net'), 'CSP must explicitly allow jsDelivr CDN');
    assert.ok(cspHeader.value.includes("'wasm-unsafe-eval'"), 'CSP must allow wasm-unsafe-eval');
    assert.equal(cspHeader.value.includes("'unsafe-eval'"), false, 'CSP must not use broad unsafe-eval');
    assert.equal(cspHeader.value.includes(' https: '), false, 'CSP must not use broad https: wildcard');
  });
});
