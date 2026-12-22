import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { VisualCapabilityMode } from '../logic/shell-governance-guard.utils';
import { GlassSurfaceComponent } from './glass-surface.component';

export type WorkspaceOverlayLayer = 'Z6' | 'Z7' | 'Z8';

const OVERLAY_Z_INDEX: Readonly<Record<WorkspaceOverlayLayer, number>> = {
  Z6: 600,
  Z7: 700,
  Z8: 800
};

/**
 * Angular-native workspace overlay shell container (Workflow Exercise — 03-ai-agent-design-workflow.md §6).
 *
 * Adopted References:
 * - Dialog overlay & focus restraint: references/frontend-design/glasscn-components/components/ui/glasscn/glass-alert-dialog.tsx
 * - Hit region (>= 44px touch / >= 28px desktop) & contrast: references/frontend-design/apple-design-skill/references/tokens.md
 * - Governance ADRs: docs/adr/ADR-006-angular-native-glass-layer.md, docs/adr/ADR-007-workspace-window-manager.md
 *
 * Deliberately Rejected:
 * - Radix Portal/React dialog primitives and competing feature-local z-index stacks.
 */
@Component({
  selector: 'app-workspace-overlay',
  standalone: true,
  imports: [GlassSurfaceComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey()'
  },
  template: `
    @if (open()) {
      <div
        class="pp-overlay-backdrop"
        [style.z-index]="resolvedZIndex()"
        [attr.data-capability]="capabilityMode()"
        (click)="onBackdropClick()"
      >
        <div
          class="pp-overlay-frame"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="title()"
          (click)="$event.stopPropagation()"
        >
          <app-glass-surface variant="elevated" [capabilityMode]="capabilityMode()">
            <header class="pp-overlay-header">
              <div>
                <h2 class="pp-overlay-title">{{ title() }}</h2>
                @if (subtitle()) {
                  <p class="pp-overlay-subtitle">{{ subtitle() }}</p>
                }
              </div>
              <button
                type="button"
                class="pp-overlay-close"
                aria-label="Kapat"
                (click)="closed.emit()"
              >
                <span class="material-icons" aria-hidden="true">close</span>
              </button>
            </header>
            <div class="pp-overlay-body">
              <ng-content />
            </div>
          </app-glass-surface>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .pp-overlay-backdrop {
        position: fixed;
        inset: 0;
        display: grid;
        place-items: center;
        padding: 16px;
        background: rgba(15, 23, 42, 0.38);
      }

      .pp-overlay-backdrop[data-capability='reduced-a11y'] {
        background: rgba(15, 23, 42, 0.62);
      }

      .pp-overlay-frame {
        width: min(560px, 100%);
        max-height: calc(100dvh - 32px);
      }

      .pp-overlay-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 16px 18px 12px;
        border-bottom: 1px solid rgba(15, 23, 42, 0.08);
      }

      .pp-overlay-title {
        margin: 0;
        font-size: 1rem;
        font-weight: 700;
        color: #0f172a;
      }

      .pp-overlay-subtitle {
        margin: 4px 0 0;
        font-size: 0.8125rem;
        color: #475569;
      }

      .pp-overlay-close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 36px;
        min-height: 36px;
        border-radius: 10px;
        border: 1px solid rgba(15, 23, 42, 0.12);
        background: transparent;
        color: #334155;
        cursor: pointer;
      }

      .pp-overlay-close:focus-visible {
        outline: 2px solid var(--pp-sapphire-500);
        outline-offset: 2px;
      }

      .pp-overlay-body {
        padding: 16px 18px;
      }
    `
  ]
})
export class WorkspaceOverlayComponent {
  readonly open = input<boolean>(false);
  readonly title = input<string>('Çalışma Alanı');
  readonly subtitle = input<string>('');
  readonly capabilityMode = input<VisualCapabilityMode>('css-only');
  readonly closeOnBackdrop = input<boolean>(true);
  readonly zLayer = input<WorkspaceOverlayLayer>('Z7');
  readonly closed = output<void>();

  readonly resolvedZIndex = computed<number>(() => OVERLAY_Z_INDEX[this.zLayer()]);

  onEscapeKey(): void {
    if (this.open()) this.closed.emit();
  }

  onBackdropClick(): void {
    if (this.closeOnBackdrop()) this.closed.emit();
  }
}
