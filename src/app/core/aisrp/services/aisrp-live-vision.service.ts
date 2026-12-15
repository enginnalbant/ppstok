import { Injectable, OnDestroy } from '@angular/core';
import { AisrpCameraService } from './aisrp-camera.service';
import { normalizeProductName } from '../identity/normalizer.utils';
import type { AisrpLabelTemplateId } from '../recognition/label-template-profiles';

@Injectable({ providedIn: 'root' })
export class AisrpLiveVisionService implements OnDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;
  private callback: ((text: string, imageDataUrl: string) => void | Promise<void>) | null = null;
  private candidate = '';
  private stableCount = 0;
  private emitted = '';
  private emptyCount = 0;
  private emptyFrameEmitted = false;
  private templateProvider: (() => AisrpLabelTemplateId) | null = null;

  constructor(private readonly camera: AisrpCameraService) {}

  start(
    onObservation: (text: string, imageDataUrl: string) => void | Promise<void>,
    templateProvider: () => AisrpLabelTemplateId = () => 'auto'
  ): void {
    this.stop();
    this.callback = onObservation;
    this.templateProvider = templateProvider;
    if (typeof window === 'undefined') return;
    void this.sample();
    this.timer = window.setInterval(() => void this.sample(), 1500);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.callback = null;
    this.templateProvider = null;
    this.candidate = '';
    this.stableCount = 0;
    this.emitted = '';
    this.emptyCount = 0;
    this.emptyFrameEmitted = false;
  }

  ngOnDestroy(): void { this.stop(); }

  private async sample(): Promise<void> {
    if (this.busy || !this.camera.isActive() || this.camera.isProcessingOcr() || this.camera.hasRecentCatalogMatch()) return;
    this.busy = true;
    try {
      const evidence = await this.camera.captureCurrentFrameEvidence(this.templateProvider?.() ?? 'auto');
      const signature = normalizeProductName(evidence.text);
      if (!signature) {
        this.emptyCount++;
        if (this.emptyCount >= 2) {
          this.candidate = '';
          this.stableCount = 0;
          this.emitted = '';
          if (!this.emptyFrameEmitted && evidence.imageDataUrl) {
            this.emptyFrameEmitted = true;
            await this.callback?.('', evidence.imageDataUrl);
          }
        }
        return;
      }
      this.emptyCount = 0;
      this.emptyFrameEmitted = false;
      if (signature === this.candidate) this.stableCount++;
      else { this.candidate = signature; this.stableCount = 1; }
      if (this.stableCount >= 2 && signature !== this.emitted) {
        this.emitted = signature;
        await this.callback?.(evidence.text, evidence.imageDataUrl);
      }
    } catch {
      this.candidate = '';
      this.stableCount = 0;
    } finally {
      this.busy = false;
    }
  }
}