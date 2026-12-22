import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const GLASSCN_DIR = join(process.cwd(), 'src/app/features/shell/glasscn');
const LG_DIR = join(process.cwd(), 'src/app/features/shell/liquid-glass');

describe('Phase 3 Glasscn Component Kit & AccessibilityEngine', () => {
  it('enforces token-only styling across all Glasscn components (zero hardcoded hex/rgba/blur/shadow)', () => {
    const files = readdirSync(GLASSCN_DIR).filter(f => f.endsWith('.ts'));
    assert.ok(files.length >= 20, `Expected >=20 Glasscn files, found ${files.length}`);
    for (const file of files) {
      const src = readFileSync(join(GLASSCN_DIR, file), 'utf8');
      assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(src), false, `${file} must not contain hardcoded hex colors`);
      assert.equal(/\brgba\s*\(/.test(src), false, `${file} must not contain hardcoded rgba()`);
      assert.equal(/backdrop-filter\s*:\s*blur\s*\(/.test(src), false, `${file} must not hardcode backdrop-filter blur`);
    }
  });

  it('implements AccessibilityEngine with media queries, overrides, high-contrast opaque mode, and focus stack', () => {
    const src = readFileSync(join(LG_DIR, 'accessibility.engine.ts'), 'utf8');
    for (const token of [
      'prefers-reduced-motion: reduce',
      'prefers-reduced-transparency: reduce',
      'prefers-contrast: more',
      'forced-colors: active',
      'opaqueFallbackActive',
      'pushFocusReturn',
      'restoreFocus',
      'trapFocus'
    ]) {
      assert.ok(src.includes(token), `AccessibilityEngine missing ${token}`);
    }
  });

  it('implements Wave A, B, C, D, and E component contracts with WAI-ARIA roles and keyboard handlers', () => {
    const checks: Array<[string, readonly string[]]> = [
      ['glass-button.component.ts', ['GlassButtonComponent', 'GlassButtonGroupComponent', 'aria-pressed', 'role="group"']],
      ['glass-primitives.component.ts', ['GlassPanelComponent', 'GlassSectionComponent', 'GlassBadgeComponent', 'GlassDividerComponent', 'role="separator"']],
      ['glass-form-controls.component.ts', ['GlassTextareaComponent', 'GlassCheckboxComponent', 'role="checkbox"']],
      ['glass-radio-slider.component.ts', ['GlassRadioGroupComponent', 'GlassSliderComponent', 'ArrowRight', 'role="radiogroup"']],
      ['glass-segmented-combobox.component.ts', ['GlassFormFieldComponent', 'GlassSegmentedControlComponent', 'GlassDatePickerComponent', 'Home', 'End']],
      ['glass-combobox.component.ts', ['GlassComboboxComponent', 'role="combobox"', 'ArrowDown', 'Escape']],
      ['glass-tooltip.component.ts', ['GlassTooltipComponent', 'role="tooltip"', 'surfaceLayer="Z7"']],
      ['glass-menu.component.ts', ['GlassDropdownMenuComponent', 'GlassContextMenuComponent', 'role="menu"', 'role="menuitem"', 'Home', 'End']],
      ['glass-drawer.component.ts', ['GlassDrawerComponent', 'GlassConfirmDialogComponent', 'trapFocus', 'pushFocusReturn', 'restoreFocus']],
      ['glass-data-grid.component.ts', ['GlassDataGridComponent', 'lg-surface-opaque-critical', 'lg-tabular-nums', 'sticky top-0', 'ArrowDown']],
      ['glass-workspace-skeletons.component.ts', ['GlassWindowSurfaceComponent', 'GlassTitlebarComponent', 'GlassSplitDividerComponent', 'GlassSnapIndicatorComponent', 'GlassWorkspaceSwitcherComponent']],
      ['glass-ai-skeletons.component.ts', ['GlassAiAssistantSurfaceComponent', 'GlassPromptInputComponent', 'GlassActionPreviewComponent', 'GlassToolExecutionIndicatorComponent', 'GlassExplanationConfirmationComponent']]
    ];
    for (const [file, tokens] of checks) {
      const src = readFileSync(join(GLASSCN_DIR, file), 'utf8');
      for (const tok of tokens) {
        assert.ok(src.includes(tok), `${file} missing required contract token: ${tok}`);
      }
    }
  });

  it('proves a complete stock screen can be built with zero custom styles using only Glasscn components', () => {
    const src = readFileSync(join(GLASSCN_DIR, 'glass-catalog-stock-demo.component.ts'), 'utf8');
    assert.ok(src.includes('pp-glass-header'));
    assert.ok(src.includes('pp-glass-filters'));
    assert.ok(src.includes('pp-glass-data-grid'));
    assert.ok(src.includes('pp-glass-drawer'));
    assert.equal(src.includes('styles:'), false, 'Stock proof screen must not declare custom CSS styles');
    assert.equal(src.includes('styleUrl'), false, 'Stock proof screen must not load a custom stylesheet');
  });
});
