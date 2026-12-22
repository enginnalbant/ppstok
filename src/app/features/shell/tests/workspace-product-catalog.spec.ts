import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AccessContext } from '../../../core/domain/access-control.utils';
import {
  DEFAULT_EXPERIENCE_PROFILE,
  OFFLINE_DATA_CLASSIFICATIONS,
  commitExperiencePatch,
  previewExperiencePatch,
  resetExperienceProfile,
  resolveSurfaceMaterialContract,
  undoExperienceChange,
  validateDensityFloor
} from '../logic/workspace-experience.utils';
import {
  WORKSPACE_APP_CATALOG,
  resolveAppAccessState,
  resolveAppByDeepLink,
  resolveAppPresentation,
  searchAppCatalog,
  validateAppCatalog
} from '../logic/workspace-app-catalog.utils';

const OWNER_CTX: AccessContext = {
  uid: 'u-1',
  email: 'owner@ppstok.local',
  emailVerified: true,
  environment: 'production',
  role: 'owner',
  active: true,
  businessScopeId: 'biz-1',
  targetBusinessScopeId: 'biz-1'
};

const VIEWER_CTX: AccessContext = { ...OWNER_CTX, uid: 'u-2', role: 'viewer' };

describe('01-product: Experience Principles, Theme, Density & Glass Frame Contract', () => {
  it('defaults to dark-graphite with light mode as first-class and supports reversible customization', () => {
    assert.equal(DEFAULT_EXPERIENCE_PROFILE.theme, 'dark-graphite');
    assert.equal(DEFAULT_EXPERIENCE_PROFILE.density, 'comfortable');

    const previewed = previewExperiencePatch(DEFAULT_EXPERIENCE_PROFILE, { theme: 'light', density: 'compact' });
    assert.equal(previewed.active.theme, 'light');
    assert.equal(previewed.isPreviewing, true);

    const committed = commitExperiencePatch(previewed);
    assert.equal(committed.isPreviewing, false);
    assert.equal(committed.history.length, 1);

    const undone = undoExperienceChange(committed);
    assert.equal(undone.active.theme, 'dark-graphite');
    assert.equal(undone.active.density, 'comfortable');

    const reset = resetExperienceProfile(committed);
    assert.deepEqual(reset.active, DEFAULT_EXPERIENCE_PROFILE);
  });

  it('enforces readable density floors and keeps content surfaces opaque/quiet while framing with glass', () => {
    for (const density of ['compact', 'comfortable', 'spacious'] as const) {
      const floor = validateDensityFloor(density, 'desktop');
      assert.ok(floor.minFontSizePx >= 12);
      assert.ok(floor.minTargetPx >= 28);
      assert.ok(floor.maxChromeHeightPx <= 44);

      const touchFloor = validateDensityFloor(density, 'touch');
      assert.ok(touchFloor.minTargetPx >= 44);
    }

    const contentMat = resolveSurfaceMaterialContract('content-surface', 'gpu-enhanced');
    assert.equal(contentMat.allowGpuLens, false);
    assert.equal(contentMat.glassVariant, 'opaque');

    const chromeMat = resolveSurfaceMaterialContract('chrome-glass', 'gpu-enhanced');
    assert.equal(chromeMat.allowGpuLens, true);
    assert.equal(chromeMat.glassVariant, 'liquid');

    const a11yMat = resolveSurfaceMaterialContract('chrome-glass', 'reduced-a11y');
    assert.equal(a11yMat.allowGpuLens, false);
    assert.equal(a11yMat.glassVariant, 'opaque');

    assert.equal(Object.keys(OFFLINE_DATA_CLASSIFICATIONS).length, 4);
  });
});

describe('01-product: Information Architecture & 23-App Catalog', () => {
  it('passes catalog validation with zero duplicate IDs, routes, missing icons, or broken loaders', async () => {
    const report = validateAppCatalog(WORKSPACE_APP_CATALOG);
    assert.equal(report.valid, true, `Catalog errors: ${report.errors.join('; ')}`);
    assert.equal(WORKSPACE_APP_CATALOG.length, 23);

    for (const app of WORKSPACE_APP_CATALOG) {
      const loaded = await app.loader();
      assert.equal(loaded.appId, app.id);
      assert.ok(loaded.componentName.length > 0);
    }
  });

  it('includes Activity Center, Appearance Studio, and all core ERP destinations with deep-link support', () => {
    assert.equal(resolveAppByDeepLink('/app/stoklar')?.id, 'ppstok.inventory');
    assert.equal(resolveAppByDeepLink('#/app/mal-kabul?id=99')?.id, 'ppstok.receiving');
    assert.equal(resolveAppByDeepLink('/app/activity-center')?.id, 'ppstok.activity-center');
    assert.equal(resolveAppByDeepLink('/app/appearance-studio')?.id, 'ppstok.appearance-studio');
    assert.equal(resolveAppByDeepLink('/app/nonexistent'), null);
  });

  it('searches labels, aliases, recent apps, and favorites deterministically', () => {
    const byAlias = searchAppCatalog('depo', [], []);
    assert.ok(byAlias.some(a => a.id === 'ppstok.inventory'));

    const emptyQuery = searchAppCatalog('', ['ppstok.receiving'], ['ppstok.ai-assistant']);
    assert.equal(emptyQuery[0].id, 'ppstok.ai-assistant');
    assert.equal(emptyQuery[1].id, 'ppstok.receiving');
  });

  it('enforces real server-aligned RBAC access states and viewport-compatible presentations', () => {
    const wizard = WORKSPACE_APP_CATALOG.find(a => a.id === 'ppstok.stock-wizard')!;
    const ownerDecision = resolveAppAccessState(wizard, OWNER_CTX);
    const viewerDecision = resolveAppAccessState(wizard, VIEWER_CTX);

    assert.equal(ownerDecision.allowed, true);
    assert.equal(ownerDecision.state, 'ready');
    assert.equal(viewerDecision.allowed, false);
    assert.equal(viewerDecision.state, 'permission-denied');
    assert.ok((viewerDecision.reason || '').length > 0);

    const inventory = WORKSPACE_APP_CATALOG.find(a => a.id === 'ppstok.inventory')!;
    assert.equal(resolveAppPresentation(inventory, 1440), 'window');
    assert.equal(resolveAppPresentation(inventory, 390), 'full-page');

    const activity = WORKSPACE_APP_CATALOG.find(a => a.id === 'ppstok.activity-center')!;
    assert.equal(resolveAppPresentation(activity, 1440), 'panel');
    assert.equal(resolveAppPresentation(activity, 390), 'sheet');
  });
});
