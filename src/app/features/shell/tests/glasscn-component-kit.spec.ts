import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { HYBRID_ICON_REGISTRY, resolveHybridIcon } from '../glasscn/hybrid-icon-registry.utils';

describe('Phase 3: Hybrid Icon Registry, Self-Hosted Fonts & Package Readiness', () => {
  it('provides unified hybrid SVG icons with non-empty paths and safe fallback', () => {
    const names = Object.keys(HYBRID_ICON_REGISTRY);
    assert.ok(names.length >= 20, `Expected >= 20 hybrid icons, got ${names.length}`);
    for (const name of names) {
      const icon = HYBRID_ICON_REGISTRY[name];
      assert.ok(icon.paths.length > 0, `Icon '${name}' must have SVG paths`);
    }
    assert.equal(resolveHybridIcon('non-existent-icon').name, 'info');
  });

  it('verifies 4 self-hosted SIL OFL variable fonts in font-manifest.json and package.json', () => {
    const manifest = JSON.parse(readFileSync(join(process.cwd(), 'src', 'assets', 'fonts', 'font-manifest.json'), 'utf8'));
    const selfHosted = manifest.fonts.filter((f: { bundlingStatus: string }) => f.bundlingStatus === 'self-hosted-fontsource-woff2');
    assert.equal(selfHosted.length, 4);
    assert.ok(manifest.localeCoverage.requiredTurkishGlyphs.includes('ğ'));
    assert.ok(manifest.localeCoverage.requiredTurkishGlyphs.includes('İ'));

    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8'));
    for (const dep of [
      '@lucide/angular',
      'motion',
      'animejs',
      'three',
      'liquid-gl',
      '@fontsource-variable/inter',
      '@fontsource-variable/jetbrains-mono',
      '@fontsource-variable/plus-jakarta-sans',
      '@fontsource-variable/ibm-plex-sans'
    ]) {
      assert.ok(pkg.dependencies[dep], `Expected dependency '${dep}' in package.json`);
    }
  });
});
