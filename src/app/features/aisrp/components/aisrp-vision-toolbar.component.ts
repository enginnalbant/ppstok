import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpCameraService, AisrpVisualOrchestratorService, type CameraScanMode } from '../../../core/aisrp/aisrp.barrel';
import type { StokKarti } from '../../../models';

@Component({
  selector: 'app-aisrp-vision-toolbar',
  imports: [MatIconModule],
  templateUrl: './aisrp-vision-toolbar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AisrpVisionToolbarComponent {
  readonly camera = inject(AisrpCameraService);
  readonly orchestrator = inject(AisrpVisualOrchestratorService);
  readonly confirmCandidate = output<StokKarti>();

  readonly scanModes: readonly { id: CameraScanMode; label: string }[] = [
    { id: 'auto_smart', label: 'Akıllı Hibrit' },
    { id: 'barcode_fast', label: 'Hızlı Barkod' },
    { id: 'label_ocr', label: 'Etiket OCR' },
    { id: 'deep_ai_inspect', label: 'Derin AI' },
  ];

  readonly filterLabel = computed(() => {
    const f = this.orchestrator.ocrFilter();
    return f === 'auto_otsu' ? 'Otsu S/B' : f === 'inverted_otsu' ? 'Ters Renk' : 'Keskin Kontrast';
  });

  cycleFilter(): void {
    const order = ['sharpen_contrast', 'auto_otsu', 'inverted_otsu'] as const;
    const cur = this.orchestrator.ocrFilter();
    this.orchestrator.ocrFilter.set(order[(order.indexOf(cur) + 1) % order.length]);
  }
}
