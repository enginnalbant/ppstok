import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import type { StokKarti, UnifiedRecognitionResult, UnmatchedRecognitionEntry } from '../../../models';

@Component({
  selector: 'app-wizard-candidate-panel',
  imports: [FormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (result && (result.decision === 'ARCHIVED_MATCH' || result.decision === 'CONFLICT_DETECTED' || result.decision === 'NEEDS_CONFIRMATION' || result.decision === 'CONFIDENCE_HIGH_BUT_MATCH_NOT_SAFE')) {
      <div role="region" aria-live="polite" aria-label="Tanıma doğrulama paneli"
           class="p-3 rounded-xl border flex flex-col gap-2.5"
           [class]="result.decision === 'CONFLICT_DETECTED' || result.decision === 'ARCHIVED_MATCH' ? 'border-rose-300 bg-rose-50/80' : 'border-amber-300 bg-amber-50/80'">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-start gap-2 min-w-0">
            <mat-icon class="text-base shrink-0" [class]="result.decision === 'CONFLICT_DETECTED' || result.decision === 'ARCHIVED_MATCH' ? 'text-rose-600' : 'text-amber-600'">
              {{ result.decision === 'ARCHIVED_MATCH' ? 'archive' : result.decision === 'CONFLICT_DETECTED' ? 'gpp_maybe' : 'fact_check' }}
            </mat-icon>
            <div class="min-w-0">
              <p class="text-xs font-bold text-slate-900">
                {{ result.decision === 'ARCHIVED_MATCH' ? 'Arşivlenmiş Ürün Tespit Edildi' : result.decision === 'CONFLICT_DETECTED' ? 'Çakışma / Kapsam Uyarısı — Onay Gerekli' : 'Benzer Adaylar — Doğru Ürünü Seçin' }}
              </p>
              <p class="text-[11px] text-slate-700 mt-0.5">{{ result.explanation }}</p>
            </div>
          </div>
          <button type="button" (click)="dismiss.emit()" aria-label="Aday panelini kapat"
                  class="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"><mat-icon class="text-sm">close</mat-icon></button>
        </div>

        @if (result.candidates.length > 0) {
          <div class="flex flex-col gap-1.5">
            @for (cand of result.candidates; track cand.part.id) {
              <button type="button" (click)="selectCandidate.emit({ part: cand.part, learnAlias: learnAlias() })"
                      class="w-full text-left p-2 rounded-lg border border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/40 cursor-pointer flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-mono text-xs font-bold text-slate-900">
                      @if (cand.diffAgainstPeer && cand.diffAgainstPeer.length > 0) {
                        @for (seg of cand.diffAgainstPeer; track $index) {
                          <span [class]="seg.different ? 'bg-amber-200 text-amber-950 px-0.5 rounded' : ''">{{ seg.text }}</span>
                        }
                      } @else { {{ cand.part.productCode }} }
                    </span>
                    <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">{{ cand.confidence }}%</span>
                    @if (cand.riskLevel === 'high' || cand.riskLevel === 'critical') {
                      <span class="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">Riskli Fark</span>
                    }
                  </div>
                  <p class="text-[11px] text-slate-700 truncate">{{ cand.part.productName }} · Mevcut: {{ cand.part.initialQty }} {{ cand.part.unit }}</p>
                  <p class="text-[10px] text-slate-500 truncate">{{ cand.explanation }}</p>
                </div>
                <span class="px-2 py-1 text-[11px] font-bold rounded-md bg-emerald-600 text-white shrink-0">Seç</span>
              </button>
            }
          </div>

          <label class="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer select-none">
            <input type="checkbox" [ngModel]="learnAlias()" (ngModelChange)="learnAlias.set($event)" class="accent-emerald-600">
            <span>Seçilen eşleşmeyi doğrulanmış alias olarak öğren</span>
          </label>
        }
      </div>
    }

    @if (unmatchedQueue.length > 0) {
      <div class="p-2.5 rounded-lg border border-slate-200 bg-white text-xs flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 text-slate-700 min-w-0">
          <mat-icon class="text-sm text-slate-500">pending_actions</mat-icon>
          <span class="font-semibold">Eşleşmeyen Kuyruk ({{ unmatchedQueue.length }}):</span>
          <span class="font-mono text-[11px] truncate">{{ unmatchedQueue[0].detectedProductCode || unmatchedQueue[0].detectedBarcode || 'Etiket' }}</span>
        </div>
        <button type="button" (click)="dismissQueued.emit(unmatchedQueue[0].id)"
                class="text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer">Kuyruktan Kaldır</button>
      </div>
    }
  `
})
export class WizardCandidatePanelComponent {
  @Input() result: UnifiedRecognitionResult | null = null;
  @Input() unmatchedQueue: UnmatchedRecognitionEntry[] = [];
  @Output() readonly selectCandidate = new EventEmitter<{ part: StokKarti; learnAlias: boolean }>();
  @Output() readonly dismiss = new EventEmitter<void>();
  @Output() readonly dismissQueued = new EventEmitter<string>();

  readonly learnAlias = signal<boolean>(true);
}
