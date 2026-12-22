import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, output, viewChild } from '@angular/core';
import { AccessibilityEngine } from '../liquid-glass/accessibility.engine';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { SurfaceLayerService } from '../liquid-glass/surface-layer.service';
import { GlassButtonComponent } from './glass-button.component';
import { GlassDialogComponent } from './glass-dialog.component';

@Component({
  selector: 'pp-glass-drawer',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onDocumentEscape()'
  },
  template: `
    @if (open()) {
      <div
        [class]="mode() === 'modal' ? 'fixed inset-0 flex justify-end' : 'h-full flex justify-end'"
        [style.z-index]="mode() === 'modal' ? layers.resolveOverlay('modal').zIndex : null"
        (keydown)="onKeydown($event)"
      >
        @if (mode() === 'modal') {
          <div class="fixed inset-0 bg-black/20" (click)="closed.emit()" aria-hidden="true"></div>
        }
        <aside
          #drawerPanel
          tabindex="-1"
          [ppGlassSurface]="mode() === 'modal' ? 'glass-modal' : 'glass-floating'"
          [surfaceRole]="mode() === 'modal' ? 'glass-drawer' : 'glass-side-panel'"
          [surfaceLayer]="mode() === 'modal' ? 'Z8' : 'Z4'"
          role="dialog"
          [attr.aria-modal]="mode() === 'modal'"
          [attr.aria-label]="title()"
          class="relative w-full max-w-md h-full flex flex-col rounded-l-[var(--lg-radius-modal)] overflow-hidden outline-none"
        >
          <header class="flex items-center justify-between gap-2 px-4 py-3 border-b border-current/10">
            <div>
              <h2 class="text-sm font-semibold text-[var(--lg-text-primary)]">{{ title() }}</h2>
              @if (subtitle()) {
                <p class="text-[11px] text-[var(--lg-text-muted)]">{{ subtitle() }}</p>
              }
            </div>
            <pp-glass-button
              variant="ghost"
              size="sm"
              icon="x"
              [iconOnly]="true"
              ariaLabel="Paneli kapat"
              (pressed)="closed.emit()"
            />
          </header>
          <div class="flex-1 overflow-auto p-4 space-y-3">
            <ng-content />
          </div>
          <footer class="px-4 py-3 border-t border-current/10 flex items-center justify-end gap-2">
            <ng-content select="[drawer-footer]" />
          </footer>
        </aside>
      </div>
    }
  `
})
export class GlassDrawerComponent {
  readonly open = input<boolean>(false);
  readonly title = input<string>('Detay Paneli');
  readonly subtitle = input<string>('');
  readonly mode = input<'modal' | 'side'>('modal');
  readonly closed = output<void>();

  readonly layers = inject(SurfaceLayerService);
  private readonly a11y = inject(AccessibilityEngine);
  private readonly panelRef = viewChild<ElementRef<HTMLElement>>('drawerPanel');
  private wasOpen = false;

  constructor() {
    effect(() => {
      const isOpen = this.open();
      if (isOpen && !this.wasOpen && this.mode() === 'modal') {
        this.a11y.pushFocusReturn();
        queueMicrotask(() => this.panelRef()?.nativeElement?.focus());
      } else if (!isOpen && this.wasOpen && this.mode() === 'modal') {
        this.a11y.restoreFocus();
      }
      this.wasOpen = isOpen;
    });
  }

  onDocumentEscape(): void {
    if (this.open()) this.closed.emit();
  }

  onKeydown(ev: KeyboardEvent): void {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      this.closed.emit();
      return;
    }
    if (this.mode() === 'modal') {
      this.a11y.trapFocus(this.panelRef()?.nativeElement ?? null, ev);
    }
  }
}

@Component({
  selector: 'pp-glass-confirm-dialog',
  standalone: true,
  imports: [GlassDialogComponent, GlassButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-glass-dialog [open]="open()" [title]="title()" (closed)="cancelled.emit()">
      <p class="text-xs leading-relaxed text-[var(--lg-text-secondary)]">{{ message() }}</p>
      <div dialogActions class="flex items-center justify-end gap-2">
        <pp-glass-button variant="ghost" size="sm" (pressed)="cancelled.emit()">
          {{ cancelLabel() }}
        </pp-glass-button>
        <pp-glass-button
          [variant]="destructive() ? 'danger' : 'primary'"
          size="sm"
          [loading]="loading()"
          (pressed)="confirmed.emit()"
        >
          {{ confirmLabel() }}
        </pp-glass-button>
      </div>
    </app-glass-dialog>
  `
})
export class GlassConfirmDialogComponent {
  readonly open = input<boolean>(false);
  readonly title = input<string>('İşlemi Onayla');
  readonly message = input<string>('');
  readonly confirmLabel = input<string>('Onayla');
  readonly cancelLabel = input<string>('Vazgeç');
  readonly destructive = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}
