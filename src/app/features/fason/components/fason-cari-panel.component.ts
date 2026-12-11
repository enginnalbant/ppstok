import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { AppStoreService } from '../../../core/state/app-store.service';
import { FasonService } from '../services/fason.service';

@Component({
  selector: 'app-fason-cari-panel',
  imports: [DecimalPipe],
  templateUrl: './fason-cari-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FasonCariPanelComponent {
  readonly store = inject(AppStoreService);
  readonly fason = inject(FasonService);

  readonly cariSummary = computed(() => {
    const id = this.fason.selectedSubIdForFilter();
    if (!id) return null;
    const list = this.store.subcontractingWorks().filter(w => w.subcontractorId === id);
    return {
      activeCount: list.filter(w => w.status !== 'TESLİM ALINDI').length,
      completedCount: list.filter(w => w.status === 'TESLİM ALINDI').length,
      totalSent: list.reduce((sum, w) => sum + w.quantity, 0)
    };
  });
}
