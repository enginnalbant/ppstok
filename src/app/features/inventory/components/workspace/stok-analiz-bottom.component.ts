import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AppUiService } from '../../../../core/state/app-ui.service';
import { buildEoqProposalRows, type AnalysisModelTemplateId } from '../../engines/stock-analysis-view.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryService } from '../../services/inventory.service';

@Component({
  selector: 'app-stok-analiz-bottom',
  imports: [DecimalPipe],
  templateUrl: './stok-analiz-bottom.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokAnalizBottomComponent {
  readonly inv = inject(InventoryService);
  readonly dash = inject(InventoryDashboardService);
  private readonly ui = inject(AppUiService);
  readonly query = input<string>('');
  readonly activeTemplate = input<AnalysisModelTemplateId>('all');

  readonly rows = computed(() =>
    buildEoqProposalRows(
      this.dash.purchaseRequirements(),
      this.dash.activeParts(),
      this.dash.unifiedLedger(),
      this.inv.store.invDb.supplierParts(),
      this.activeTemplate(),
      this.query()
    )
  );

  openPlanning(): void {
    this.ui.activeTab.set('planlama');
  }
}
