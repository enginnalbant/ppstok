import { Injectable, OnDestroy } from '@angular/core';
import { AisrpCameraService } from './aisrp-camera.service';
import { normalizeProductName } from '../identity/normalizer.utils';
import type { AisrpLabelTemplateId } from '../recognition/label-template-profiles';

@Injectable({ providedIn: 'root' })
export class AisrpLiveVisionService implements OnDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;
  private callback: ((text: string) => void) | null = null;
  private candidate = '';
  private stableCount = 0;
  private emitted = '';
  private emptyCount = 0;
  private templateProvider: (() => AisrpLabelTemplateId) | null = null;

  constructor(private readonly camera: AisrpCameraService) {}

  start(onText: (text: string) => void, templateProvider: () => AisrpLabelTemplateId = () => 'auto'): void {
    this.stop();
    this.callback = onText;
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
  }

  ngOnDestroy(): void { this.stop(); }

  private async sample(): Promise<void> {
    if (this.busy || !this.camera.isActive() || this.camera.isProcessingOcr() || this.camera.hasRecentCatalogMatch()) return;
    this.busy = true;
    try {
      const text = await this.camera.captureCurrentFrameForOcr(this.templateProvider?.() ?? 'auto');
      const signature = normalizeProductName(text);
      if (!signature) {
        this.emptyCount++;
        if (this.emptyCount >= 2) { this.candidate = ''; this.stableCount = 0; this.emitted = ''; }
        return;
      }
      this.emptyCount = 0;
      if (signature === this.candidate) this.stableCount++;
      else { this.candidate = signature; this.stableCount = 1; }
      if (this.stableCount >= 2 && signature !== this.emitted) {
        this.emitted = signature;
        this.callback?.(text);
      }
    } catch {
      this.candidate = '';
      this.stableCount = 0;
    } finally {
      this.busy = false;
    }
  }
}