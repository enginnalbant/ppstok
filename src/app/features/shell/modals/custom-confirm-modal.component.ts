import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AppUiService } from '../../../core/state/app-ui.service';

@Component({
  selector: 'app-custom-confirm-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ui.customConfirmState().isOpen) {
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
        <div class="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
          <div class="space-y-1">
            <h3 class="text-sm font-bold text-slate-900">{{ ui.customConfirmState().title }}</h3>
            <p class="text-xs text-slate-600 leading-relaxed">{{ ui.customConfirmState().message }}</p>
          </div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" (click)="ui.closeCustomConfirm()"
                    class="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer">
              {{ ui.customConfirmState().cancelText }}
            </button>
            <button type="button" (click)="ui.handleCustomConfirm()"
                    class="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer">
              {{ ui.customConfirmState().confirmText }}
            </button>
          </div>
        </div>
      </div>
    }
  `
})
export class CustomConfirmModalComponent {
  readonly ui = inject(AppUiService);
}
