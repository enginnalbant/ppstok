import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function extractConstArray(source: string, constName: string): string[] {
  const match = source.match(new RegExp(`export const ${constName}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as const`));
  assert.ok(match, `Could not find ${constName} array in firestore-helpers.ts`);
  return [...match[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
}

describe('Documentation, Ownership Matrix & Compose Artifact Contract', () => {
  it('provides a complete README with Bun setup, 3 profiles, test commands, and doc links', () => {
    const readme = readFileSync('README.md', 'utf8');
    assert.ok(readme.trim().length > 500, 'README.md must not be empty');
    assert.ok(readme.includes('bun install --frozen-lockfile'), 'README must document frozen Bun install');
    assert.ok(readme.includes('bun run test:ci'), 'README must document test:ci command');
    assert.ok(readme.includes('bun run check:arch'), 'README must document check:arch command');
    assert.ok(readme.includes('bun run verify:wasm'), 'README must document verify:wasm command');
    assert.ok(readme.includes('DATA_OWNERSHIP_MATRIX.md'), 'README must link to DATA_OWNERSHIP_MATRIX.md');
    assert.ok(readme.includes('AGENTS.md'), 'README must link to AGENTS.md');
    assert.ok(readme.includes('--profile ai'), 'README must document local AI Compose profile');
  });

  it('ensures every build context/Dockerfile referenced by docker-compose.yml exists', () => {
    const compose = readFileSync('docker-compose.yml', 'utf8');
    const buildBlocks = [...compose.matchAll(/context:\s*(\S+)\s*\n\s*dockerfile:\s*(\S+)/g)];
    assert.ok(buildBlocks.length >= 3, 'Expected at least 3 service build definitions in docker-compose.yml');

    for (const [, contextDir, dockerfileName] of buildBlocks) {
      const fullPath = join(contextDir, dockerfileName);
      assert.equal(existsSync(fullPath), true, `Missing Dockerfile referenced in docker-compose.yml: ${fullPath}`);
      const content = readFileSync(fullPath, 'utf8');
      assert.ok(content.includes('USER appuser'), `${fullPath} must run as non-root appuser`);
    }
  });

  it('documents all Firestore core, inventory engine, and outbox collections in DATA_OWNERSHIP_MATRIX.md', () => {
    const helpersSource = readFileSync('src/app/core/database/firestore-helpers.ts', 'utf8');
    const coreCols = extractConstArray(helpersSource, 'ALL_COLLECTIONS');
    const invCols = extractConstArray(helpersSource, 'INVENTORY_ENGINE_COLLECTIONS');
    assert.equal(coreCols.length, 19);
    assert.equal(invCols.length, 11);

    const matrix = readFileSync('docs/ai-bi/DATA_OWNERSHIP_MATRIX.md', 'utf8');
    for (const col of coreCols) {
      assert.ok(matrix.includes(`\`${col}\``), `DATA_OWNERSHIP_MATRIX.md missing core collection: ${col}`);
    }
    for (const col of invCols) {
      assert.ok(matrix.includes(`\`${col}\``), `DATA_OWNERSHIP_MATRIX.md missing inventory collection: ${col}`);
    }
    assert.ok(matrix.includes('`integrationOutbox`'), 'DATA_OWNERSHIP_MATRIX.md missing integrationOutbox');
  });
});
