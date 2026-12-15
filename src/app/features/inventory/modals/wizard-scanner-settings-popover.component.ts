import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import type { DuplicateScanPolicy } from '../../../models';
import {
  clampDuplicateWindowMs,
  MAX_DUPLICATE_WINDOW_MS,
  MIN_DUPLICATE_WINDOW_MS,
  normalizeDuplicatePolicy
} from '../engines/duplicate-scan-guard.utils';
import { InventoryEngineService } from '../services/inventory-engine.service';

@Component({
  selector: 'app-wizard-scanner-settings-popover',
  imports: [FormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative">
      <button type="button" (click)="open.set(!open())" [attr.aria-expanded]="open()" aria-label="Tarayıcı ayarları"
              class="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center justify-center gap-1">
        <mat-icon class="text-sm">tune</mat-icon><span class="hidden sm:inline">Ayarlar</span>
      </button>

      @if (open()) {
        <div role="dialog" aria-label="Tarayıcı tekrar okuma ayarları"
             class="absolute right-0 mt-1.5 z-30 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3 shadow-lg flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-slate-900">Tekrar Tarama Koruması</span>
            <button type="button" (click)="open.set(false)" aria-label="Ayarları kapat"
                    class="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"><mat-icon class="text-sm">close</mat-icon></button>
          </div>

          <label class="flex flex-col gap-1">
            <div class="flex items-center justify-between text-[11px] font-medium text-slate-700">
              <span>Bekleme süresi</span>
              <span class="font-mono font-bold text-slate-900">{{ windowMs() }} ms</span>
            </div>
            <input type="range" [min]="minMs" [max]="maxMs" step="250" [ngModel]="windowMs()"
                   (ngModelChange)="onWindowChange($event)" aria-label="Tekrar tarama bekleme süresi milisaniye"
                   class="w-full accent-slate-900 cursor-pointer">
          </label>

          <div class="flex flex-col gap-1">
            <span class="text-[11px] font-medium text-slate-700">Aynı kod tekrar okunduğunda</span>
            <div class="grid grid-cols-3 gap-1" role="radiogroup" aria-label="Tekrar tarama politikası">
              @for (opt of policies; track opt.value) {
                <button type="button" (click)="onPolicyChange(opt.value)" [attr.aria-pressed]="policy() === opt.value"
                        [class]="policy() === opt.value ? 'min-h-[38px] px-2 py-1 text-[11px] font-semibold rounded-lg bg-slate-900 text-white cursor-pointer' : 'min-h-[38px] px-2 py-1 text-[11px] font-medium rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer'">
                  {{ opt.label }}
                </button>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `
})
export class WizardScannerSettingsPopoverComponent {
  private readonly engine = inject(InventoryEngineService);
  readonly open = signal<boolean>(false);
  readonly minMs = MIN_DUPLICATE_WINDOW_MS;
  readonly maxMs = MAX_DUPLICATE_WINDOW_MS;
  readonly policies: { value: DuplicateScanPolicy; label: string }[] = [
    { value: 'ignore', label: 'Yoksay' },
    { value: 'warn', label: 'Uyar' },
    { value: 'confirm', label: 'Onayla' }
  ];

  windowMs(): number { return clampDuplicateWindowMs(this.engine.settings().duplicateWindowMs); }
  policy(): DuplicateScanPolicy { return normalizeDuplicatePolicy(this.engine.settings().duplicatePolicy); }

  onWindowChange(raw: number): void {
    const duplicateWindowMs = clampDuplicateWindowMs(Number(raw));
    void this.engine.updateSettings({ ...this.engine.settings(), duplicateWindowMs });
  }

  onPolicyChange(duplicatePolicy: DuplicateScanPolicy): void {
    void this.engine.updateSettings({ ...this.engine.settings(), duplicatePolicy });
  }
}
