import { Injectable, OnDestroy, signal } from '@angular/core';
import { analyzeImageQuality, calculateSafeRoiAndScale, enhanceImageDataForDecode } from '../vision/image-quality.utils';

@Injectable({ providedIn: 'root' })
export class AisrpOcrEngine implements OnDestroy {
  readonly isProcessing = signal(false);
  private worker: Awaited<ReturnType<typeof import('tesseract.js').createWorker>> | null = null;

  async readVideo(video: HTMLVideoElement): Promise<string> {
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight || typeof document === 'undefined') return '';
    const roi = calculateSafeRoiAndScale(video.videoWidth, video.videoHeight, { x: 0.08, y: 0.12, width: 0.84, height: 0.76 }, 1280);
    const canvas = document.createElement('canvas');
    canvas.width = roi.targetWidth; canvas.height = roi.targetHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return '';
    ctx.drawImage(video, roi.crop.x, roi.crop.y, roi.crop.width, roi.crop.height, 0, 0, canvas.width, canvas.height);
    return this.readCanvas(canvas, ctx, ctx.getImageData(0, 0, canvas.width, canvas.height));
  }

  async readCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, imageData: ImageData): Promise<string> {
    if (this.isProcessing()) return '';
    this.isProcessing.set(true);
    try {
      const report = analyzeImageQuality(imageData);
      if (report.needsEnhancement) {
        const enhanced = enhanceImageDataForDecode(imageData, 'contrast');
        ctx.putImageData(new ImageData(new Uint8ClampedArray(enhanced.data), enhanced.width, enhanced.height), 0, 0);
      }
      const { createWorker } = await import('tesseract.js');
      this.worker ??= await createWorker('tur+eng');
      return (await this.worker.recognize(canvas)).data.text.trim();
    } catch {
      return '';
    } finally {
      this.isProcessing.set(false);
    }
  }

  ngOnDestroy(): void { void this.worker?.terminate(); }
}