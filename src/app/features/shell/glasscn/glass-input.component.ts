import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassIconComponent } from './glass-icon.component';

@Component({
  selector: 'app-glass-input',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-1">
      @if (label()) {
        <label [attr.for]="inputId()" class="block text-xs font-medium opacity-85">{{ label() }}</label>
      }
      <div
        ppGlassSurface="glass-control"
        [businessCritical]="businessCritical()"
        surfaceLayer="Z2"
        surfaceRole="input"
        class="flex items-center gap-2 rounded-[var(--lg-radius-control)] px-2.5 py-1.5"
        [class.ring-1]="!!errorText()"
        [class.ring-rose-500]="!!errorText()">
        @if (leadingIcon()) {
          <app-glass-icon [name]="leadingIcon()!" [size]="16" class="opacity-65" />
        }
        <input
          [id]="inputId()"
          [type]="type()"
          [value]="value()"
          [placeholder]="placeholder()"
          [disabled]="disabled()"
          [attr.aria-invalid]="errorText() ? 'true' : null"
          [attr.aria-describedby]="errorText() ? inputId() + '-err' : hint() ? inputId() + '-hint' : null"
          (input)="onInput($event)"
          class="w-full bg-transparent text-xs outline-none placeholder:opacity-55 lg-tabular-nums" />
      </div>
      @if (errorText()) {
        <p [id]="inputId() + '-err'" role="alert" class="text-[11px] text-rose-600 font-medium">{{ errorText() }}</p>
      } @else if (hint()) {
        <p [id]="inputId() + '-hint'" class="text-[11px] opacity-65">{{ hint() }}</p>
      }
    </div>
  `
})
export class GlassInputComponent {
  readonly inputId = input<string>('glass-input');
  readonly label = input<string>('');
  readonly type = input<'text' | 'number' | 'search' | 'email'>('text');
  readonly value = input<string>('');
  readonly placeholder = input<string>('');
  readonly hint = input<string>('');
  readonly errorText = input<string>('');
  readonly leadingIcon = input<string | null>(null);
  readonly disabled = input<boolean>(false);
  readonly businessCritical = input<boolean>(true);
  readonly valueChange = output<string>();

  onInput(event: Event): void {
    this.valueChange.emit((event.target as HTMLInputElement).value);
  }
}
