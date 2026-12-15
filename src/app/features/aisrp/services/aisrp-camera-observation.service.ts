import { Injectable, inject } from '@angular/core';
import type { ProductResolutionResult } from '../../../models';
import { AisrpPlatformService } from '../../../core/aisrp/aisrp.barrel';
import { AisrpMultimodalVisionService } from './aisrp-multimodal-vision.service';

@Injectable({ providedIn: 'root' })
export class AisrpCameraObservationService {
  private readonly platform = inject(AisrpPlatformService);
  private readonly vision = inject(AisrpMultimodalVisionService);

  async resolve(text: string, imageDataUrl: string): Promise<ProductResolutionResult | null> {
    if (imageDataUrl) {
      const verifiedLabel = await this.vision.readAndVerify({ text, imageDataUrl });
      if (verifiedLabel) return this.platform.analyzeLabelText(verifiedLabel, 'label').resolution;
    }
    return text.trim() ? this.platform.analyzeLabelText(text, 'ocr').resolution : null;
  }
}