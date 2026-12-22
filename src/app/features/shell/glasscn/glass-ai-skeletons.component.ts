import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassButtonComponent } from './glass-button.component';
import { GlassInputComponent } from './glass-input.component';
import { GlassBadgeComponent } from './glass-primitives.component';
import { GlassStatusIndicatorComponent } from './glass-data-views.component';

@Component({
  selector: 'pp-glass-ai-surface',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      ppGlassSurface="glass-floating"
      surfaceRole="glass-ai-surface"
      surfaceLayer="Z4"
      aria-label="AI Asistan Yüzeyi"
      class="rounded-[var(--lg-radius-window)] p-3 space-y-3"
    >
      <header class="flex items-center justify-between gap-2">
        <h3 class="text-xs font-semibold text-[var(--lg-text-primary)]">{{ title() }}</h3>
        <pp-glass-badge tone="info">{{ statusText() }}</pp-glass-badge>
      </header>
      <ng-content />
    </section>
  `
})
export class GlassAiAssistantSurfaceComponent {
  readonly title = input<string>('PPSTOK AI Asistan');
  readonly statusText = input<string>('Hazır');
}

@Component({
  selector: 'pp-glass-prompt-input',
  standalone: true,
  imports: [GlassInputComponent, GlassButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-end gap-2">
      <div class="flex-1">
        <app-glass-input
          [label]="label()"
          [placeholder]="placeholder()"
          [value]="prompt()"
          (valueChange)="prompt.set($event)"
        />
      </div>
      <pp-glass-button
        variant="primary"
        [loading]="loading()"
        [disabled]="!prompt().trim()"
        (pressed)="onSubmit()"
      >
        Gönder
      </pp-glass-button>
    </div>
  `
})
export class GlassPromptInputComponent {
  readonly label = input<string>('Komut veya soru');
  readonly placeholder = input<string>('Örn: Kritik stokları özetle...');
  readonly loading = input<boolean>(false);
  readonly prompt = model<string>('');
  readonly submitted = output<string>();

  onSubmit(): void {
    const text = this.prompt().trim();
    if (!text) return;
    this.submitted.emit(text);
    this.prompt.set('');
  }
}

@Component({
  selector: 'pp-glass-action-preview',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ppGlassSurface="glass-standard"
      surfaceRole="glass-action-preview"
      class="rounded-[var(--lg-radius-card)] p-3 space-y-1.5"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-semibold text-[var(--lg-text-primary)]">{{ actionName() }}</span>
        <pp-glass-badge tone="warning">{{ riskLevel() }}</pp-glass-badge>
      </div>
      <p class="text-xs text-[var(--lg-text-muted)]">{{ summary() }}</p>
    </div>
  `
})
export class GlassActionPreviewComponent {
  readonly actionName = input<string>('');
  readonly riskLevel = input<string>('Onay Gerekli');
  readonly summary = input<string>('');
}

@Component({
  selector: 'pp-glass-tool-indicator',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassStatusIndicatorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ppGlassSurface="glass-subtle"
      surfaceRole="glass-tool-indicator"
      class="inline-flex items-center gap-2 px-2.5 py-1 rounded-[var(--lg-radius-pill)]"
    >
      <pp-glass-status [label]="toolName()" [state]="state()" />
    </div>
  `
})
export class GlassToolExecutionIndicatorComponent {
  readonly toolName = input<string>('');
  readonly state = input<'ok' | 'warn' | 'error' | 'idle'>('idle');
}

@Component({
  selector: 'pp-glass-explanation-confirm',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ppGlassSurface="glass-elevated"
      surfaceRole="glass-explanation-confirm"
      class="rounded-[var(--lg-radius-card)] p-3 space-y-2.5"
    >
      <p class="text-xs text-[var(--lg-text-secondary)]">{{ explanation() }}</p>
      <div class="flex items-center justify-end gap-2">
        <pp-glass-button size="sm" variant="ghost" (pressed)="rejected.emit()">Reddet</pp-glass-button>
        <pp-glass-button size="sm" variant="primary" (pressed)="approved.emit()">Onayla ve Yürüt</pp-glass-button>
      </div>
    </div>
  `
})
export class GlassExplanationConfirmationComponent {
  readonly explanation = input<string>('');
  readonly approved = output<void>();
  readonly rejected = output<void>();
}
