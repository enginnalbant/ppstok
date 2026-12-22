import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  Z_LAYER_COMPOSITION_MAP,
  assertNoLiquidGlassOnLayer,
  isLayerAbove,
  validateLayerStackOrder
} from '../logic/z-layer-composition.utils';
import {
  WORKSPACE_SCHEMA_VERSION,
  migrateWorkspaceSnapshot,
  normalizeLayoutTree,
  resolveTabConflict,
  sanitizeExportedLayout,
  serializeWorkspaceSnapshot
} from '../logic/workspace-persistence.utils';
import {
  computeClampedMenuPosition,
  dismissOverlayByTrigger,
  listShortcutConflicts,
  pushOverlay,
  resolveActiveFocusScope,
  resolveShortcutBinding,
  shouldSuppressGlobalShortcut
} from '../logic/routing-overlay-focus.utils';
import { createInitialWorkspaceState } from '../logic/workspace-state-machine.utils';
import {
  ACCENT_PALETTE_ROLES,
  SEMANTIC_CONTRAST_PAIRS,
  SPACING_SCALE_PX,
  computeContrastRatio,
  normalizeThemeState
} from '../design-system/design-tokens.utils';
import {
  ICON_REGISTRY,
  TYPOGRAPHY_ROLES,
  normalizeTurkishText,
  resolveSemanticIcon
} from '../design-system/typography-icons.utils';
import { LiquidLensAdapter, resolveLiquidBackend } from '../design-system/liquid-lens-adapter.utils';

describe('02-architecture: Z0-Z9 Layer Composition (Component-Only Liquid Glass)', () => {
  it('enforces strict Z0..Z9 ordering and forbids liquid glass on structural layers', () => {
    assert.equal(validateLayerStackOrder(), true);
    assert.equal(isLayerAbove('Z7', 'Z6'), true);
    assert.equal(isLayerAbove('Z6', 'Z5'), true);
    assert.equal(isLayerAbove('Z5', 'Z4'), true);
    assert.equal(isLayerAbove('Z4', 'Z2'), true);

    for (const policy of Object.values(Z_LAYER_COMPOSITION_MAP)) {
      assert.equal(policy.allowLayerLiquidGlass, false);
      assert.throws(() => assertNoLiquidGlassOnLayer(policy.id, true), /cannot apply liquid glass/i);
    }

    const css = readFileSync(resolve(process.cwd(), 'src/styles/design-tokens.css'), 'utf8');
    const layerRules = css.match(/\.pp-layer-[a-z-]+\s*\{[^}]*\}/g) || [];
    assert.ok(layerRules.length >= 6);
    for (const rule of layerRules) {
      assert.equal(/backdrop-filter/i.test(rule), false, `Structural layer rule must not apply backdrop-filter: ${rule}`);
    }
  });

  it('migrates workspace snapshots v1->v3, sanitizes exported layouts, and resolves tab conflicts', () => {
    const initial = createInitialWorkspaceState({ width: 1440, height: 900 });
    const snap = serializeWorkspaceSnapshot(initial, ['ppstok.dashboard', 'ppstok.inventory'], 1000);
    assert.equal(snap.schemaVersion, WORKSPACE_SCHEMA_VERSION);

    const migrated = migrateWorkspaceSnapshot({ schemaVersion: 1, activeWorkspaceId: 'ws-1', workspaces: [], openWindowDescriptors: [] });
    assert.equal(migrated.snapshot?.schemaVersion, WORKSPACE_SCHEMA_VERSION);
    assert.equal(migrated.migratedFromVersion, 1);

    const corrupt = migrateWorkspaceSnapshot({ schemaVersion: 99 });
    assert.equal(corrupt.snapshot, null);
    assert.ok(corrupt.diagnosticCorruptCopy);

    const sanitized = sanitizeExportedLayout({ activeWorkspaceId: 'ws-1', token: 'secret', stoklar: [1, 2], nested: { idToken: 'x', ok: true } });
    assert.equal('token' in sanitized, false);
    assert.equal('stoklar' in sanitized, false);
    assert.equal('idToken' in (sanitized['nested'] as Record<string, unknown>), false);

    const normalizedTree = normalizeLayoutTree({
      kind: 'split',
      direction: 'vertical',
      ratio: 0.95,
      first: { kind: 'leaf', windowId: 'w1' },
      second: { kind: 'leaf', windowId: 'w2' }
    });
    assert.equal(normalizedTree?.kind === 'split' ? normalizedTree.ratio : 0, 0.75);

    const newer = { ...snap, updatedAt: 2000 };
    assert.equal(resolveTabConflict(snap, newer).updatedAt, 2000);
  });

  it('coordinates overlays, IME/input shortcut suppression, conflict detection, and clamped menus', () => {
    let stack = pushOverlay([], { id: 'ctx', ownerId: 'shell', layer: 'Z5', focusPolicy: 'roving-menu', dismissPolicy: 'escape-and-outside', restoreFocusTargetId: 'btn-1' });
    stack = pushOverlay(stack, { id: 'crit', ownerId: 'auth', layer: 'Z7', focusPolicy: 'modal-trap', dismissPolicy: 'explicit-only', restoreFocusTargetId: 'btn-1' });
    assert.equal(resolveActiveFocusScope(stack, true), 'modal');

    // Critical explicit-only overlay ignores Escape and outside click
    assert.equal(dismissOverlayByTrigger(stack, 'escape').dismissed, null);
    assert.equal(dismissOverlayByTrigger(stack, 'outside-click').dismissed, null);
    const afterExplicit = dismissOverlayByTrigger(stack, 'explicit');
    assert.equal(afterExplicit.dismissed?.id, 'crit');
    assert.equal(resolveActiveFocusScope(afterExplicit.stack, true), 'global-overlay');

    // IME composition and focused input suppress global shortcuts
    assert.equal(shouldSuppressGlobalShortcut({ combo: 'Ctrl+K', activeScope: 'workspace', isInputFocused: false, isComposing: true }), true);
    assert.equal(shouldSuppressGlobalShortcut({ combo: 'Ctrl+K', activeScope: 'workspace', isInputFocused: true, isComposing: false }), true);
    assert.equal(shouldSuppressGlobalShortcut({ combo: 'Escape', activeScope: 'workspace', isInputFocused: true, isComposing: false }), false);

    const bindings = [
      { id: 'cmd', combo: 'Alt+K', scope: 'workspace' as const, priority: 10, label: 'Komut Paleti' },
      { id: 'dup', combo: 'Alt+K', scope: 'workspace' as const, priority: 5, label: 'Çakışan Kısayol' }
    ];
    assert.equal(listShortcutConflicts(bindings).length, 1);
    assert.equal(resolveShortcutBinding(bindings, { combo: 'Alt+K', activeScope: 'workspace', isInputFocused: false, isComposing: false })?.id, 'cmd');

    const clamped = computeClampedMenuPosition(1420, 880, 220, 180, { width: 1440, height: 900 });
    assert.ok(clamped.x + 220 <= 1440 && clamped.y + 180 <= 900);
  });
});

describe('03-design-system: Tokens, WCAG Contrast, Typography, Icons & LiquidLensAdapter', () => {
  it('passes WCAG AA (>= 4.5:1) contrast for all dark-graphite and light semantic pairs', () => {
    for (const mode of ['dark-graphite', 'light'] as const) {
      for (const pair of SEMANTIC_CONTRAST_PAIRS[mode]) {
        const ratio = computeContrastRatio(pair.fgHex, pair.bgHex);
        assert.ok(ratio >= pair.minRatio, `${mode} ${pair.name} contrast ${ratio} < ${pair.minRatio}`);
      }
    }
    assert.equal(Object.keys(ACCENT_PALETTE_ROLES).length, 9);
    assert.equal(SPACING_SCALE_PX[0], 4);
    assert.equal(SPACING_SCALE_PX[SPACING_SCALE_PX.length - 1], 96);

    const invalid = normalizeThemeState({ schemaVersion: 99 });
    assert.equal(invalid.state.mode, 'dark-graphite');
    assert.ok(invalid.diagnostic);
  });

  it('defines all 13 typography roles (tabular numerals on KPI/numeric), Turkish casing, and single-family icon registry', () => {
    assert.equal(Object.keys(TYPOGRAPHY_ROLES).length, 13);
    assert.equal(TYPOGRAPHY_ROLES.kpi.tabularNums, true);
    assert.equal(TYPOGRAPHY_ROLES.numeric.tabularNums, true);
    assert.equal(TYPOGRAPHY_ROLES.identifier.fontFamily, 'mono');
    assert.equal(normalizeTurkishText('İSTANBUL IŞIK'), 'istanbul ışık');

    assert.equal(Object.keys(ICON_REGISTRY).length, 18);
    assert.equal(resolveSemanticIcon('stock').family, 'material-icons');
  });

  it('rejects structural layers in LiquidLensAdapter and follows WebGPU -> WebGL2 -> WebGL -> CSS -> solid fallback chain', () => {
    const adapter = new LiquidLensAdapter();
    assert.throws(
      () =>
        adapter.register(
          { lensId: 'bad-layer', componentSelector: '.pp-layer-workspace', targetKind: 'structural-layer', variant: 'liquid-refract', zIndex: 10 },
          { webgpu: true, webgl2: true, webgl: true, backdropFilter: true, capabilityMode: 'gpu-enhanced' }
        ),
      /structural layers cannot use liquid glass/i
    );

    const h1 = adapter.register(
      { lensId: 'dock-pill', componentSelector: 'nav.pp-glass-liquid', targetKind: 'component', variant: 'liquid-refract', zIndex: 400 },
      { webgpu: true, webgl2: true, webgl: true, backdropFilter: true, capabilityMode: 'gpu-enhanced' }
    );
    assert.equal(h1.backend, 'webgpu');
    assert.equal(h1.effectiveVariant, 'liquid-refract');
    assert.equal(adapter.getActiveCount(), 1);
    h1.destroy();
    assert.equal(adapter.getActiveCount(), 0);

    assert.equal(resolveLiquidBackend({ webgpu: false, webgl2: true, webgl: true, backdropFilter: true, capabilityMode: 'gpu-enhanced' }), 'webgl2');
    assert.equal(resolveLiquidBackend({ webgpu: false, webgl2: false, webgl: false, backdropFilter: true, capabilityMode: 'css-only' }), 'css-backdrop');
    assert.equal(resolveLiquidBackend({ webgpu: true, webgl2: true, webgl: true, backdropFilter: true, capabilityMode: 'reduced-a11y' }), 'solid-opaque');
  });
});
