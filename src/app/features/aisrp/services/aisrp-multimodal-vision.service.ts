import { Injectable, inject } from '@angular/core';
import { AiAssistantService } from '../../ai-assistant/services/ai-assistant.service';
import { AisrpPlatformService } from '../../../core/aisrp/aisrp.barrel';
import { normalizeBarcodeCanonical, normalizeProductName, normalizeSkuCanonical } from '../../../core/aisrp/identity/normalizer.utils';

interface VisionFrame {
  readonly text: string;
  readonly imageDataUrl: string;
}

interface VisionObservations {
  stock_code: string | null;
  stock_name: string | null;
  barcode: string | null;
  confidence: { stock_code: number; stock_name: number; barcode: number };
}

interface VisionResponse {
  observations: VisionObservations;
  selection_authorized: false;
}

@Injectable({ providedIn: 'root' })
export class AisrpMultimodalVisionService {
  private readonly ai = inject(AiAssistantService);
  private readonly platform = inject(AisrpPlatformService);
  private disabledUntil = 0;
  private busy = false;

  async readAndVerify(frame: VisionFrame): Promise<string | null> {
    if (this.busy || Date.now() < this.disabledUntil || !frame.imageDataUrl) return null;
    const config = this.ai.runtimeConfig();
    if (config.provider === 'local_bi' || !config.serviceBaseUrl.trim()) return null;

    this.busy = true;
    try {
      const suggestions = frame.text.trim() ? this.platform.runSemanticSearch(frame.text).slice(0, 12) : [];
      const fabric = this.platform.indexFabric();
      const candidates = suggestions.flatMap(candidate => {
        const product = fabric.productsById.get(candidate.productId)?.product;
        return product ? [{
          product_id: product.id,
          product_code: product.productCode,
          product_name: product.productName,
          barcode: product.barcode ?? null
        }] : [];
      });
      const url = new URL('/api/ai/vision/recognize', config.serviceBaseUrl);
      if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') return null;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_data_url: frame.imageDataUrl,
          ocr_text: frame.text.slice(0, 3000),
          candidates,
          provider: config.provider,
          model_name: config.modelName
        }),
        signal: AbortSignal.timeout(25_000)
      });
      if (response.status === 404 || response.status === 503) {
        this.disabledUntil = Date.now() + 60_000;
        return null;
      }
      if (!response.ok) return null;
      const payload = await response.json() as VisionResponse;
      if (payload.selection_authorized !== false || !payload.observations) return null;
      const verified = this.findUniqueObservedProduct(payload.observations);
      if (!verified) return null;
      return [
        `PRODUCT NO (URUN KODU): ${verified.productCode}`,
        `MODEL: ${verified.productName}`,
        `BARCODE (BARKOD): ${verified.barcode || verified.productCode}`
      ].join('\n');
    } catch {
      return null;
    } finally {
      this.busy = false;
    }
  }

  private findUniqueObservedProduct(observed: VisionObservations) {
    const fabric = this.platform.indexFabric();
    const fields: Array<{ key: keyof VisionObservations; value: string | null; confidence: number; normalize: (value: string) => string }> = [
      { key: 'stock_code', value: observed.stock_code, confidence: observed.confidence?.stock_code ?? 0, normalize: normalizeSkuCanonical },
      { key: 'stock_name', value: observed.stock_name, confidence: observed.confidence?.stock_name ?? 0, normalize: normalizeProductName },
      { key: 'barcode', value: observed.barcode, confidence: observed.confidence?.barcode ?? 0, normalize: normalizeBarcodeCanonical }
    ];
    const trusted = fields.filter(field => typeof field.value === 'string' && field.value.trim() && field.confidence >= 0.82);
    if (trusted.length < 2) return null;

    let intersection: Set<string> | null = null;
    for (const field of trusted) {
      const value = field.normalize(field.value!);
      const ids = new Set<string>();
      for (const [productId, meta] of fabric.productsById) {
        const product = meta.product;
        const matches = field.key === 'stock_code'
          ? normalizeSkuCanonical(product.productCode) === value
          : field.key === 'stock_name'
            ? normalizeProductName(product.productName) === value
            : normalizeBarcodeCanonical(product.barcode ?? '') === value
              || Boolean(observed.stock_code && normalizeBarcodeCanonical(observed.stock_code) === value
                && normalizeBarcodeCanonical(product.productCode) === value);
        if (matches) ids.add(productId);
      }
      if (ids.size === 0) return null;
      if (intersection === null) intersection = new Set<string>(ids);
      else {
        const shared = new Set<string>();
        for (const id of intersection) if (ids.has(id)) shared.add(id);
        intersection = shared;
      }
      if (intersection.size === 0) return null;
    }

    if (!intersection || intersection.size !== 1) return null;
    const productId = [...intersection][0];
    return fabric.productsById.get(productId)?.product ?? null;
  }
}