import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpCameraService, AisrpPlatformService, AisrpVisualOrchestratorService } from '../../../core/aisrp/aisrp.barrel';
import type { AisrpInputChannel, ScanSessionMode } from '../../../models';
import { AisrpCameraStageComponent } from './aisrp-camera-stage.component';
import { AisrpResultCardComponent } from './aisrp-result-card.component';
import { AisrpSearchGraphComponent } from './aisrp-search-graph.component';
import { AisrpSessionListComponent } from './aisrp-session-list.component';
import { AisrpCatalogManagerComponent } from './aisrp-catalog-manager.component';
import { AisrpPipelineWorkflowComponent } from './aisrp-pipeline-workflow.component';
import { AisrpProductPopupComponent } from './aisrp-product-popup.component';
import { AisrpMultiScanListComponent } from './aisrp-multi-scan-list.component';

interface ChannelOption {
  id: AisrpInputChannel;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-aisrp-tab',
  imports: [
    MatIconModule,
    AisrpCameraStageComponent,
    AisrpMultiScanListComponent,
    AisrpProductPopupComponent,
    AisrpResultCardComponent,
    AisrpSessionListComponent,
    AisrpSearchGraphComponent,
    AisrpCatalogManagerComponent,
    AisrpPipelineWorkflowComponent
  ],
  templateUrl: './aisrp-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AisrpTabComponent {
  readonly platform = inject(AisrpPlatformService);
  readonly camera = inject(AisrpCameraService);
  private readonly orchestrator = inject(AisrpVisualOrchestratorService);

  readonly activeSubPanel = signal<'center' | 'intel' | 'knowledge'>('center');
  readonly selectedGraphProductId = signal<string | null>(null);
  readonly isSyncing = signal(false);
  readonly syncSummary = signal<string | null>(null);

  readonly channels: ReadonlyArray<ChannelOption> = [
    { id: 'barcode', label: 'Kamera Barkod / QR', icon: 'qr_code_scanner' },
    { id: 'label', label: 'Etiket OCR', icon: 'document_scanner' },
    { id: 'manual', label: 'Stok Kodu Manuel', icon: 'dialpad' },
    { id: 'ocr', label: 'Stok Adı Semantik', icon: 'manage_search' },
    { id: 'hid', label: 'HID Okuyucu', icon: 'keyboard' },
    { id: 'image', label: 'Görsel Yükle', icon: 'add_photo_alternate' }
  ];

  readonly isLiveActive = computed(() =>
    this.camera.isActive() || this.platform.session().state === 'ACTIVE' || this.platform.session().state === 'MATCHED'
  );

  readonly isChannelSelected = (id: AisrpInputChannel): boolean => {
    const active = this.platform.activeChannel();
    if (id === 'barcode') return active === 'barcode' || active === 'qr' || active === 'camera';
    return active === id;
  };

  setMode(mode: ScanSessionMode): void {
    this.orchestrator.setSessionModeWithRoi(mode);
  }

  selectChannel(channel: AisrpInputChannel): void {
    this.platform.activeChannel.set(channel);
    this.activeSubPanel.set(channel === 'ocr' ? 'intel' : 'center');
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
      this.syncSummary.set(`${count} ürün yerel indekste`);
    } finally {
      this.isSyncing.set(false);
    }
  }
}
