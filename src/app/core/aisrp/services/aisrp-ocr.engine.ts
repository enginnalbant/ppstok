import { Injectable, OnDestroy, signal } from '@angular/core';
import { analyzeImageQuality, calculateSafeRoiAndScale, enhanceImageDataForDecode } from '../vision/image-quality.utils';
import { getPortPilatesLabelTemplate, type AisrpLabelTemplateId, type AisrpLabelTemplateProfile, type NormalizedLabelRegion } from '../recognition/label-template-profiles';

export interface AisrpOcrFrameEvidence { readonly text: string; readonly imageDataUrl: string; }

@Injectable({ providedIn: 'root' })
export class AisrpOcrEngine implements OnDestroy {
  readonly isProcessing = signal(false);
  private worker: Awaited<ReturnType<typeof import('tesseract.js').createWorker>> | null = null;

  async readVideo(video: HTMLVideoElement, templateId: AisrpLabelTemplateId = 'auto'): Promise<string> {
    return (await this.readVideoEvidence(video, templateId)).text;
  }

  async readVideoEvidence(video: HTMLVideoElement, templateId: AisrpLabelTemplateId = 'auto'): Promise<AisrpOcrFrameEvidence> {
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight || typeof document === 'undefined') {
      return { text: '', imageDataUrl: '' };
    }
    const template = getPortPilatesLabelTemplate(templateId);
    const crop = this.calculateCaptureCrop(video.videoWidth, video.videoHeight, template);
    const canvas = document.createElement('canvas');
    const captureScale = Math.min(1, 1280 / crop.width);
    canvas.width = Math.max(1, Math.round(crop.width * captureScale));
    canvas.height = Math.max(1, Math.round(crop.height * captureScale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { text: '', imageDataUrl: '' };
    ctx.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
    const imageDataUrl = canvas.toDataURL('image/jpeg', 0.76);
    if (!template) {
      const text = await this.readCanvas(canvas, ctx, ctx.getImageData(0, 0, canvas.width, canvas.height));
      return { text, imageDataUrl };
    }

    const name = await this.readRegion(canvas, template.productNameRegion);
    const code = await this.readRegion(canvas, template.productCodeRegion);
    const barcode = await this.readRegion(canvas, template.barcodeTextRegion);
    const text = [
      code ? `PRODUCT NO (URUN KODU): ${code}` : '',
      name ? `MODEL: ${name}` : '',
      barcode ? `BARCODE (BARKOD): ${barcode}` : ''
    ].filter(Boolean).join('\\n');
    return { text, imageDataUrl };
  }

  private calculateCaptureCrop(width: number, height: number, template: AisrpLabelTemplateProfile | null): { x: number; y: number; width: number; height: number } {
    if (!template) {
      const roi = calculateSafeRoiAndScale(width, height, { x: 0.08, y: 0.12, width: 0.84, height: 0.76 }, 1280);
      return roi.crop;
    }
    const maxWidth = width * 0.84;
    const maxHeight = height * 0.76;
    let cropWidth = maxWidth;
    let cropHeight = cropWidth / template.aspectRatio;
    if (cropHeight > maxHeight) {
      cropHeight = maxHeight;
      cropWidth = cropHeight * template.aspectRatio;
    }
    return {
      x: (width - cropWidth) / 2,
      y: (height - cropHeight) / 2,
      width: cropWidth,
      height: cropHeight
    };
  }

  private async readRegion(source: HTMLCanvasElement, region: NormalizedLabelRegion): Promise<string> {
    const sx = Math.round(source.width * region.x);
    const sy = Math.round(source.height * region.y);
    const sw = Math.max(1, Math.round(source.width * region.width));
    const sh = Math.max(1, Math.round(source.height * region.height));
    const scale = Math.min(6, 1400 / sw, 900 / sh);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return '';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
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