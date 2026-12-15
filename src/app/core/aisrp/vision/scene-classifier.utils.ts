/**
 * Visual Scene Understanding & Target Classifier Engine.
 * Determines WHAT the camera is looking at (BarcoPro label, barcode, text, or blurry/empty)
 * and WHAT identifiers/families/attributes to search for before querying the stock database.
 */
import type { ImageQualityReport } from '../../../models';
import { extractAurolisStockCode } from '../recognition/visual-signal-parser.utils';
import { isNonIdentifyingBarcode } from './barcopro-label-layout.utils';
import { extractTechnicalAttributes } from '../catalog-knowledge/attributes/attribute-intelligence.utils';
import { familyFor, profileOf } from '../catalog-knowledge/code-intelligence/code-grammar.utils';
import { canonicalizeCode } from '../catalog-knowledge/ingestion/catalog-ingest.utils';

export type CameraSceneKind =
  | 'barcopro_label'
  | 'barcode_label'
  | 'stock_code_text'
  | 'product_name_text'
  | 'blurry_or_dark'
  | 'empty_scene';

export interface SceneUnderstanding {
  readonly sceneKind: CameraSceneKind;
  readonly sceneLabelTr: string;
  readonly readinessScore: number;
  readonly guidanceTr: string;
  readonly detectedTargets: {
    readonly stockCode: string | null;
    readonly productName: string | null;
    readonly validBarcode: string | null;
    readonly familyHint: string | null;
    readonly attributes: readonly string[];
  };
}

export function classifyCameraScene(input: {
  quality?: ImageQualityReport | null;
  layoutDetected?: boolean;
  codeText?: string;
  nameText?: string;
  barcodeValue?: string;
  rawFrameText?: string;
}): SceneUnderstanding {
  const q = input.quality;
  const stockCode = extractAurolisStockCode(input.codeText) ?? extractAurolisStockCode(input.rawFrameText);
  const validBarcode = input.barcodeValue && !isNonIdentifyingBarcode(input.barcodeValue) ? input.barcodeValue.trim() : null;
  const productName = (input.nameText ?? '').trim().length >= 3 ? input.nameText!.trim() : null;
  const combinedText = [input.codeText, input.nameText, input.rawFrameText].filter(Boolean).join(' ');
  const attrs = extractTechnicalAttributes(combinedText).map(a => `${a.key}:${a.normalizedValue}`);
  const familyHint = stockCode ? familyFor(profileOf(canonicalizeCode(stockCode))) : null;

  const detectedTargets = { stockCode, productName, validBarcode, familyHint, attributes: attrs };

  if (q && (q.isBlurry || q.brightnessScore < 35)) {
    return {
      sceneKind: 'blurry_or_dark',
      sceneLabelTr: q.isBlurry ? 'Odak Bulanık' : 'Yetersiz Işık',
      readinessScore: 25,
      guidanceTr: q.isBlurry ? 'Kamerayı 15-25 cm sabit tutun veya Dondur kullanın.' : 'Flaşı açın veya etiketi daha aydınlık alana alın.',
      detectedTargets,
    };
  }

  if (input.layoutDetected && (stockCode || productName)) {
    return {
      sceneKind: 'barcopro_label',
      sceneLabelTr: 'BarcoPro Stok Etiketi Algılandı',
      readinessScore: 96,
      guidanceTr: familyHint ? `Aile: ${familyHint} · Çapraz doğrulama hazır.` : 'Etiket bölgeleri kilitlendi, çapraz doğrulama yapılıyor.',
      detectedTargets,
    };
  }

  if (validBarcode) {
    return {
      sceneKind: 'barcode_label',
      sceneLabelTr: 'Geçerli Barkod / QR Algılandı',
      readinessScore: 92,
      guidanceTr: `Barkod (${validBarcode}) tam indeksle karşılaştırılıyor.`,
      detectedTargets,
    };
  }

  if (stockCode) {
    return {
      sceneKind: 'stock_code_text',
      sceneLabelTr: 'Stok Kodu Metni Algılandı',
      readinessScore: 88,
      guidanceTr: `Stok kodu (${stockCode}) katalog grameriyle doğrulanıyor.`,
      detectedTargets,
    };
  }

  if (productName) {
    return {
      sceneKind: 'product_name_text',
      sceneLabelTr: 'Ürün Adı Metni Algılandı',
      readinessScore: 76,
      guidanceTr: attrs.length > 0 ? `Teknik nitelikler (${attrs.slice(0, 2).join(', ')}) ile karşılaştırılıyor.` : 'Ürün adı AI anlamsal eşleştirme ile analiz ediliyor.',
      detectedTargets,
    };
  }

  return {
    sceneKind: 'empty_scene',
    sceneLabelTr: 'Etiket Bekleniyor',
    readinessScore: 45,
    guidanceTr: 'Stok kodu, ürün adı veya barkodu çerçeve içine hizalayın.',
    detectedTargets,
  };
}
