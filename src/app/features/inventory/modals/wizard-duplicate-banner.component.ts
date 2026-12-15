import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export interface DuplicateBannerState {
  mode: 'warn' | 'confirm';
  code: string;
  itemName: string;
  repeatCount: number;
}

@Component({
  selector: 'app-wizard-duplicate-banner',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (alert) {
      <div role="status" aria-live="polite"
           class="p-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <mat-icon class="text-base text-amber-600 shrink-0">repeat</mat-icon>
          <div class="min-w-0">
            <p class="font-bold truncate">
              {{ alert.mode === 'confirm' ? 'Tekrar ekle?' : 'Aynı kod tekrar okundu (×' + alert.repeatCount + ')' }}
            </p>
            <p class="text-[11px] text-amber-800 truncate">
              {{ alert.itemName }}
              @if (alert.mode === 'confirm') { <span> · Tekrar ×{{ alert.repeatCount }}</span> }
            </p>
          </div>
        </div>

        @if (alert.mode === 'confirm') {
          <div class="flex items-center gap-1.5">
            <button type="button" (click)="dismiss.emit()" aria-label="Tekrar eklemeyi iptal et"
                    class="min-h-[36px] px-2.5 py-1 rounded-md border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer">
              İptal
            </button>
            <button type="button" (click)="confirmRepeat.emit()" aria-label="Ürünü tekrar ekle"
                    class="min-h-[36px] px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer">
              Tekrar Ekle (+1)
            </button>
          </div>
        }
      </div>
    }
  `
})
export class WizardDuplicateBannerComponent {
  @Input() alert: DuplicateBannerState | null = null;
  @Output() readonly confirmRepeat = new EventEmitter<void>();
  @Output() readonly dismiss = new EventEmitter<void>();
}
