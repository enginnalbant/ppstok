import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AppTab } from '../../../core/state/app-ui.service';
import {
  FRONTEND_ROUTE_MIGRATION_REGISTRY,
  SHELL_MODE_STORAGE_KEY,
  listRoutesByWave,
  resolveRouteMigrationEntry,
  resolveShellRuntimeMode,
  resolveTabFromDeepLink
} from '../logic/shell-migration-registry.utils';
import {
  AUTHORITATIVE_BUSINESS_COLLECTIONS,
  REQUIRED_OBSERVABLE_STATES,
  WORKSPACE_PREFS_PREFIX,
  assertWorkspacePrefKey,
  isSafeWorkspacePrefKey,
  resolveVisualCapabilityMode,
  selectReferencesForTask
} from '../logic/shell-governance-guard.utils';

const ALL_21_TABS: readonly AppTab[] = [
  'dashboard', 'siparisler', 'completed_orders', 'planlama', 'talep_listesi',
  'stoklar', 'stok_raporlari', 'stok_analiz', 'stok_sihirbazi',
  'cariler', 'cari_hareketleri', 'cari_bakiye', 'cari_analiz', 'mutabakat',
  'fason', 'mal_kabul', 'araclar', 'islerim',
  'ai_asistan', 'ai_kategorizasyon', 'aisrp_scanner'
];

describe('Frontend Workspace Governance — Route Registry & Shell Switch (00-program-charter)', () => {
  it('registers all 21 AppTab routes with unique appId, owner, wave, deep link, and legacy rollback', () => {
    const appIds = new Set<string>();
    const deepLinks = new Set<string>();
    for (const tab of ALL_21_TABS) {
      const entry = resolveRouteMigrationEntry(tab);
      assert.equal(entry.tab, tab);
      assert.ok(entry.appId.startsWith('ppstok.'));
      assert.ok(entry.owner.length > 3);
      assert.ok(['W5-P1', 'W5-P2', 'W5-P3'].includes(entry.wave));
      assert.ok(entry.deepLinkPath.startsWith('/app/'));
      assert.equal(entry.rollbackTarget, 'legacy');
      appIds.add(entry.appId);
      deepLinks.add(entry.deepLinkPath);
    }
    assert.equal(Object.keys(FRONTEND_ROUTE_MIGRATION_REGISTRY).length, 21);
    assert.equal(appIds.size, 21);
    assert.equal(deepLinks.size, 21);
  });

  it('assigns high-frequency workflows to first migration wave W5-P1', () => {
    const firstWaveTabs = listRoutesByWave('W5-P1').map(r => r.tab).sort();
    assert.deepEqual(firstWaveTabs, ['ai_asistan', 'dashboard', 'mal_kabul', 'stok_sihirbazi', 'stoklar']);
  });

  it('preserves deep link resolution and defaults shell switch safely to legacy escape route', () => {
    assert.equal(SHELL_MODE_STORAGE_KEY, 'ppstok.workspace.shellMode.v1');
    assert.equal(resolveShellRuntimeMode({}), 'legacy');
    assert.equal(resolveShellRuntimeMode({ storedValue: 'workspace' }), 'workspace');
    assert.equal(resolveShellRuntimeMode({ querySearch: '?shell=legacy', storedValue: 'workspace' }), 'legacy');
    assert.equal(resolveShellRuntimeMode({ querySearch: '?shell=workspace', storedValue: 'legacy' }), 'workspace');
    assert.equal(resolveShellRuntimeMode({ storedValue: 'invalid-mode' }), 'legacy');

    assert.equal(resolveTabFromDeepLink('/app/stoklar'), 'stoklar');
    assert.equal(resolveTabFromDeepLink('#/app/mal-kabul?receipt=12'), 'mal_kabul');
    assert.equal(resolveTabFromDeepLink('/app/unknown-route'), null);
  });
});

describe('Frontend Workspace Governance — Capability Fallback, Storage Boundary & AI Routing', () => {
  it('enforces reduced-a11y and CSS-only fallbacks before allowing optional GPU enhancement', () => {
    assert.equal(
      resolveVisualCapabilityMode({
        webglSupported: true,
        gpuEffectsEnabled: true,
        prefersReducedMotion: true,
        prefersReducedTransparency: false,
        viewportWidth: 1440
      }),
      'reduced-a11y'
    );
    assert.equal(
      resolveVisualCapabilityMode({
        webglSupported: true,
        gpuEffectsEnabled: true,
        prefersReducedMotion: false,
        prefersReducedTransparency: true,
        viewportWidth: 1440
      }),
      'reduced-a11y'
    );
    assert.equal(
      resolveVisualCapabilityMode({
        webglSupported: false,
        gpuEffectsEnabled: true,
        prefersReducedMotion: false,
        prefersReducedTransparency: false,
        viewportWidth: 1440
      }),
      'css-only'
    );
    assert.equal(
      resolveVisualCapabilityMode({
        webglSupported: true,
        gpuEffectsEnabled: true,
        prefersReducedMotion: false,
        prefersReducedTransparency: false,
        viewportWidth: 390
      }),
      'css-only'
    );
    assert.equal(
      resolveVisualCapabilityMode({
        webglSupported: true,
        gpuEffectsEnabled: true,
        prefersReducedMotion: false,
        prefersReducedTransparency: false,
        viewportWidth: 1440
      }),
      'gpu-enhanced'
    );
  });

  it('strictly isolates versioned workspace preference keys from authoritative ERP collections', () => {
    assert.equal(WORKSPACE_PREFS_PREFIX, 'ppstok.workspace.');
    assert.equal(isSafeWorkspacePrefKey('ppstok.workspace.layout.v1'), true);
    assert.equal(assertWorkspacePrefKey('ppstok.workspace.shellMode.v1'), 'ppstok.workspace.shellMode.v1');
    assert.equal(isSafeWorkspacePrefKey('ppstok.workspace.layout'), false);
    assert.equal(isSafeWorkspacePrefKey('stoklar'), false);

    for (const collection of AUTHORITATIVE_BUSINESS_COLLECTIONS) {
      assert.equal(isSafeWorkspacePrefKey(collection), false);
      assert.equal(isSafeWorkspacePrefKey(`ppstok.workspace.${collection}.v1`), false);
      assert.throws(() => assertWorkspacePrefKey(`ppstok.workspace.${collection}.v1`), /business collection/i);
    }

    assert.deepEqual([...REQUIRED_OBSERVABLE_STATES], [
      'loading', 'empty', 'error', 'offline', 'permission-denied', 'stale-data'
    ]);
  });

  it('routes AI design tasks to narrow reference subsets without excluded HIG/demo paths', () => {
    const componentRoutes = selectReferencesForTask('new-component');
    assert.ok(componentRoutes.some(r => r.repoId === 'glasscn-components'));
    assert.ok(componentRoutes.some(r => r.repoId === 'apple-design-skill'));
    for (const route of componentRoutes) {
      assert.ok(route.paths.length > 0 && route.paths.length <= 4);
      for (const p of route.paths) {
        assert.ok(!p.includes('references/hig/'), `Excluded HIG path leaked: ${p}`);
        assert.ok(!p.includes('liquidGL/assets/'), `Excluded liquidGL asset leaked: ${p}`);
      }
    }
    const defectRoutes = selectReferencesForTask('defect-correction');
    assert.ok(defectRoutes.some(r => r.repoId === 'superpowers'));
  });
});

describe('Frontend Workspace Governance — Filesystem, Reference Citations & Zero-React Contracts', () => {
  const root = process.cwd();

  it('has all required Wave W0 governance artifacts, ADRs, and pinned SHAs', () => {
    const requiredFiles = [
      '.gitmodules',
      'docs/frontend-design/reference-manifest.json',
      'docs/frontend-design/reference-graph.json',
      'docs/frontend-design/REFERENCE_CATALOG.md',
      'docs/frontend-design/THIRD_PARTY_NOTICES.md',
      'docs/frontend-design/AI_DESIGN_WORKFLOW.md',
      'src/assets/fonts/font-manifest.json',
      'docs/adr/ADR-006-angular-native-glass-layer.md',
      'docs/adr/ADR-007-workspace-window-manager.md',
      'docs/adr/ADR-008-optional-gpu-rendering-fallback.md',
      'docs/adr/ADR-009-workspace-persistence-separation.md',
      'scripts/sync-frontend-references.mjs',
      'scripts/verify-frontend-licenses.mjs'
    ];
    for (const rel of requiredFiles) {
      assert.equal(existsSync(resolve(root, rel)), true, `Missing required governance file: ${rel}`);
    }

    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
    const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    assert.equal('react' in allDeps, false);
    assert.equal('react-dom' in allDeps, false);
    assert.equal('next' in allDeps, false);
  });

  it('verifies workflow exercise primitives cite pinned references and Angular-native fallbacks', () => {
    const primitiveSrc = readFileSync(
      resolve(root, 'src/app/features/shell/components/glass-surface.component.ts'),
      'utf8'
    );
    const overlaySrc = readFileSync(
      resolve(root, 'src/app/features/shell/components/workspace-overlay.component.ts'),
      'utf8'
    );
    assert.match(primitiveSrc, /references\/frontend-design\/glasscn-components/);
    assert.match(primitiveSrc, /references\/frontend-design\/apple-design-skill\/references\/tokens\.md/);
    assert.match(primitiveSrc, /prefers-reduced-transparency/);
    assert.match(overlaySrc, /role="dialog"/);
    assert.match(overlaySrc, /aria-modal="true"/);
    assert.match(overlaySrc, /Escape/);
  });
});
