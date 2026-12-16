import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpCameraService, AisrpPlatformService, AisrpVisualOrchestratorService } from '../../../core/aisrp/aisrp.barrel';
import type { ScanSessionMode } from '../../../models';
import { AisrpCameraStageComponent } from './aisrp-camera-stage.component';
import { AisrpSearchGraphComponent } from './aisrp-search-graph.component';
import { AisrpCatalogManagerComponent } from './aisrp-catalog-manager.component';
import { AisrpProductPopupComponent } from './aisrp-product-popup.component';
import { AisrpMultiScanListComponent } from './aisrp-multi-scan-list.component';

@Component({
  selector: 'app-aisrp-tab',
  imports: [
    MatIconModule,
    AisrpCameraStageComponent,
    AisrpMultiScanListComponent,
    AisrpProductPopupComponent,
    AisrpSearchGraphComponent,
    AisrpCatalogManagerComponent,
  ],
  templateUrl: './aisrp-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AisrpTabComponent {
  readonly platform = inject(AisrpPlatformService);
  readonly camera = inject(AisrpCameraService);
  readonly orchestrator = inject(AisrpVisualOrchestratorService);

  readonly activeSubPanel = signal<'center' | 'intel' | 'knowledge'>('center');
  readonly selectedGraphProductId = signal<string | null>(null);
  readonly isSyncing = signal(false);
  readonly syncSummary = signal<string | null>(null);

  readonly isLiveActive = computed(() =>
    this.camera.isActive() || this.platform.session().state === 'ACTIVE' || this.platform.session().state === 'MATCHED'
  );
  readonly multiCount = computed(() => this.platform.session().items.length);

  setMode(mode: ScanSessionMode): void {
    this.orchestrator.setSessionModeWithRoi(mode);
  }

  openProductGraph(productId: string): void {
    this.selectedGraphProductId.set(productId);
    this.activeSubPanel.set('intel');
  }

  async syncLocalIndex(): Promise<void> {
    if (this.isSyncing()) return;
    this.isSyncing.set(true);
    try {
      const count = await this.platform.syncLocalCatalog();
      this.syncSummary.set(`${count}`);
    } finally {
      this.isSyncing.set(false);
    }
  }
}
