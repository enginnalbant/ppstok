import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatCappedCount } from './operational-data-grid.utils';

export type GlassBadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'ai';

const TONE_ICONS: Readonly<Record<GlassBadgeTone, string>> = {
  neutral: 'label',
  success: 'check_circle',
  warning: 'warning',
  danger: 'error',
  info: 'info',
  ai: 'auto_awesome'
};

@Component({
  selector: 'app-glass-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="pp-glass-subtle inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold pp-tabular"
      [attr.data-tone]="tone()"
      [attr.aria-label]="ariaLabel() || label()"
    >
      <span class="material-icons text-[13px]" aria-hidden="true">{{ iconName() }}</span>
      <span>{{ displayLabel() }}</span>
    </span>
  `
})
export class GlassBadgeComponent {
  readonly tone = input<GlassBadgeTone>('neutral');
  readonly label = input<string>('');
  readonly count = input<number | null>(null);
  readonly ariaLabel = input<string>('');

  readonly iconName = computed(() => TONE_ICONS[this.tone()]);
  readonly displayLabel = computed(() =>
    this.count() !== null ? formatCappedCount(this.count()!) : this.label()
  );
}
