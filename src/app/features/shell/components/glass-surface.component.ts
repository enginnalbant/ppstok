import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { VisualCapabilityMode } from '../logic/shell-governance-guard.utils';

export type GlassSurfaceVariant = 'thin' | 'regular' | 'elevated' | 'opaque';

/**
 * Angular-native glass surface primitive (Workflow Exercise — 03-ai-agent-design-workflow.md §6).
 *
 * Adopted References:
 * - Material & hairline border contract: references/frontend-design/glasscn-components/components/ui/glasscn/glass-card.tsx
 * - Contrast & functional-layer restraint: references/frontend-design/apple-design-skill/references/tokens.md
 * - Governance ADRs: docs/adr/ADR-006-angular-native-glass-layer.md, docs/adr/ADR-008-optional-gpu-rendering-fallback.md
 *
 * Deliberately Rejected:
 * - React/Next/shadcn runtime primitives and Tailwind plugin dependencies from glasscn-components.
 * - Mandatory WebGL canvas backing (CSS-only baseline is mandatory; reduced-a11y forces opaque high-contrast surface).
 */
@Component({
  selector: 'app-glass-surface',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="pp-glass-surface"
      [attr.data-variant]="effectiveVariant()"
      [attr.data-capability]="capabilityMode()"
      [attr.data-interactive]="interactive() ? 'true' : null"
      [attr.aria-label]="ariaLabel() || null"
    >
      <ng-content />
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .pp-glass-surface {
        position: relative;
        border-radius: 14px;
        border: 1px solid rgba(15, 23, 42, 0.12);
        background: rgba(255, 255, 255, 0.82);
        color: #0f172a;
        backdrop-filter: blur(14px) saturate(140%);
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.65);
        transition: border-color 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
      }

      .pp-glass-surface[data-variant='thin'] {
        background: rgba(255, 255, 255, 0.68);
        backdrop-filter: blur(10px) saturate(130%);
        -webkit-backdrop-filter: blur(10px) saturate(130%);
      }

      .pp-glass-surface[data-variant='elevated'] {
        background: rgba(255, 255, 255, 0.9);
        border-color: rgba(15, 23, 42, 0.16);
        box-shadow: 0 18px 42px rgba(15, 23, 42, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.8);
      }

      .pp-glass-surface[data-variant='opaque'],
      .pp-glass-surface[data-capability='reduced-a11y'] {
        background: #ffffff;
        border-color: #cbd5e1;
        backdrop-filter: none;
        -webkit-backdrop-filter: none;
        box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08);
      }

      .pp-glass-surface[data-interactive='true']:hover {
        border-color: rgba(37, 99, 235, 0.35);
      }

      @media (prefers-reduced-transparency: reduce) {
        .pp-glass-surface {
          background: #ffffff;
          border-color: #cbd5e1;
          backdrop-filter: none;
          -webkit-backdrop-filter: none;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .pp-glass-surface {
          transition: none;
        }
      }
    `
  ]
})
export class GlassSurfaceComponent {
  readonly variant = input<GlassSurfaceVariant>('regular');
  readonly capabilityMode = input<VisualCapabilityMode>('css-only');
  readonly interactive = input<boolean>(false);
  readonly ariaLabel = input<string>('');

  readonly effectiveVariant = computed<GlassSurfaceVariant>(() =>
    this.capabilityMode() === 'reduced-a11y' ? 'opaque' : this.variant()
  );
}
