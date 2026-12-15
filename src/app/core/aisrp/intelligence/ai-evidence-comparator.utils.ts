/**
 * 5-Axis AI Evidence Comparator & Live Pipeline Telemetry Engine.
 * Compares candidate stock records across Code, Barcode, Name, Technical Attributes, and Family,
 * returning structured explainable reasoning and live 7-stage pipeline diagnostics.
 */
import type { StokKarti } from '../../../models';
import { canonicalSku, scoreNameSimilarity } from '../recognition/visual-signal-parser.utils';
import type { VisualLabelObservation, VisualMatchResult } from '../recognition/visual-stock-matcher.utils';
import { extractTechnicalAttributes } from '../catalog-knowledge/attributes/attribute-intelligence.utils';
import { familyFor, profileOf } from '../catalog-knowledge/code-intelligence/code-grammar.utils';
import { canonicalizeCode } from '../catalog-knowledge/ingestion/catalog-ingest.utils';

export interface CandidateAxisScore {
  readonly product: StokKarti;
  readonly codeScore: number;
  readonly barcodeScore: number;
  readonly nameScore: number;
  readonly attributeScore: number;
  readonly familyScore: number;
  readonly totalScore: number;
  readonly verdictTr: string;
}

export interface AiComparisonReport {
  readonly rows: readonly CandidateAxisScore[];
  readonly winnerSummaryTr: string;
  readonly decisionRuleTr: string;
}

export type PipelineStageState = 'idle' | 'running' | 'passed' | 'warning' | 'blocked';

export interface PipelineStageStatus {
  readonly step: number;
  readonly id: string;
  readonly titleTr: string;
  readonly methodTr: string;
  readonly state: PipelineStageState;
  readonly detailTr: string;
}

function scoreCandidateAxes(product: StokKarti, obs: VisualLabelObservation, match: VisualMatchResult): CandidateAxisScore {
  const pCode = canonicalSku(product.productCode);
  const codeScore = match.extractedCode
    ? (pCode === match.extractedCode ? 100 : pCode.includes(match.extractedCode) ? 75 : 0)
    : 0;
  const barcodeScore = match.validBarcode
    ? (pCode === match.validBarcode || canonicalSku(product.barcode ?? '') === match.validBarcode ? 100 : 0)
    : 0;
  const nameScore = obs.nameText ? Math.round(scoreNameSimilarity(obs.nameText, product.productName) * 100) : 0;

  const qAttrs = extractTechnicalAttributes([obs.nameText, obs.rawFrameText].filter(Boolean).join(' '));
  const pAttrs = extractTechnicalAttributes(product.productName);
  let attributeScore = 0;
  if (qAttrs.length > 0) {
    const matched = qAttrs.filter(qa => pAttrs.some(pa => pa.key === qa.key && pa.normalizedValue === qa.normalizedValue)).length;
    attributeScore = Math.round((matched / qAttrs.length) * 100);
  }

  const qFam = match.extractedCode ? familyFor(profileOf(canonicalizeCode(match.extractedCode))) : null;
  const pFam = familyFor(profileOf(canonicalizeCode(product.productCode)));
  const familyScore = qFam && pFam && qFam === pFam ? 100 : 0;

  const totalScore = Math.min(100, Math.round(
    Math.max(codeScore, barcodeScore) * 0.55 + nameScore * 0.30 + attributeScore * 0.10 + familyScore * 0.05
  ));
  const verdictTr = totalScore >= 90 ? 'Doğrulandı' : totalScore >= 70 ? 'Güçlü Aday' : 'Düşük Uyum';
  return { product, codeScore, barcodeScore, nameScore, attributeScore, familyScore, totalScore, verdictTr };
}

export function buildAiComparisonReport(obs: VisualLabelObservation, match: VisualMatchResult): AiComparisonReport {
  const rows = match.candidates.slice(0, 4).map(c => scoreCandidateAxes(c.product, obs, match));
  if (match.hasConflict) {
    return {
      rows,
      winnerSummaryTr: 'Çakışma tespit edildi — otomatik seçim güvenlik nedeniyle engellendi.',
      decisionRuleTr: 'Kural: Kod/Barkod ile Ürün Adı farklı stoklara işaret ederse operatör onayı zorunludur.',
    };
  }
  if (match.autoSelectAllowed && match.selected) {
    return {
      rows,
      winnerSummaryTr: `${match.selected.productCode} · ${match.selected.productName} çoklu kanıtla doğrulandı.`,
      decisionRuleTr: 'Kural: Exact kod/barkod veya >=%88 tekil ürün adı eşleşmesi otomatik onaylanır.',
    };
  }
  if (rows.length > 0) {
    return {
      rows,
      winnerSummaryTr: `${rows.length} olası aday karşılaştırıldı; emin olmak için onayınız bekleniyor.`,
      decisionRuleTr: 'Kural: Orta güven veya yakın adaylarda rastgele seçim yapılmaz.',
    };
  }
  return {
    rows: [],
    winnerSummaryTr: 'Kamerada mevcut stoklarla eşleşen yeterli kanıt yok.',
    decisionRuleTr: 'Kural: Sıfır rastgele stok — kanıtsız tarama boş döner.',
  };
}

export function buildLivePipelineStages(ctx: {
  cameraActive: boolean;
  isBlurry: boolean;
  isObserving: boolean;
  obs: VisualLabelObservation | null;
  match: VisualMatchResult | null;
  sessionMode: 'single' | 'sequential';
}): PipelineStageStatus[] {
  const { cameraActive, isBlurry, isObserving, obs, match, sessionMode } = ctx;
  const hasOcrErr = Boolean(obs?.ocrError);
  const hasAnySignal = Boolean(obs?.barcodeValue || obs?.codeText || obs?.nameText);
  const hasIdentifier = Boolean(match?.validBarcode || match?.extractedCode || match?.extractedName || match?.selected);
  const grammarDetail = match?.validBarcode
    ? `1. Barkod tanımlayıcı: ${match.validBarcode}`
    : match?.extractedCode
      ? `2. Stok kodu profili: ${match.extractedCode}`
      : match?.extractedName
        ? `3. Ürün adı + nitelik ayrıştırıldı`
        : isObserving ? 'Tanımlayıcı aranıyor...' : 'Barkod, kod veya ürün adı bekleniyor';

  return [
    {
      step: 1, id: 'capture', titleTr: 'Kamera & Kare Seçimi', methodTr: '30/60 FPS + Odak',
      state: !cameraActive ? 'idle' : isBlurry ? 'warning' : 'passed',
      detailTr: !cameraActive ? 'Kamera kapalı' : isBlurry ? 'Bulanık kare atlandı — dokunarak odaklayın' : 'Net akış aktif',
    },
    {
      step: 2, id: 'preprocess', titleTr: 'Görüntü Ön İşleme', methodTr: 'Unsharp + Otsu S/B',
      state: !cameraActive ? 'idle' : isObserving ? 'running' : obs ? 'passed' : 'idle',
      detailTr: obs ? `Geçiş: ${obs.passUsed ?? 'roi'} (${obs.durationMs ?? 0}ms)` : 'Hazır',
    },
    {
      step: 3, id: 'layout', titleTr: 'Etiket Bölge Tespiti', methodTr: '10×3 cm ROI Kilit',
      state: !cameraActive ? 'idle' : isObserving ? 'running' : obs ? (obs.layoutDetected || hasAnySignal ? 'passed' : 'idle') : 'idle',
      detailTr: !obs ? 'Etiket hizalama bekleniyor' : obs.passUsed === 'barcode_only' ? 'Barkod ROI üzerinden anında kilitlendi' : obs.layoutDetected ? 'Etiket bölgesi (ROI) kilitlendi' : 'Aktif odak çerçevesi taranıyor',
    },
    {
      step: 4, id: 'ocr_bc', titleTr: 'Barkod & OCR Motoru', methodTr: '1.Barkod → 2.Kod → 3.Ad',
      state: hasOcrErr ? 'blocked' : isObserving ? 'running' : hasAnySignal ? 'passed' : 'idle',
      detailTr: hasOcrErr ? (obs?.ocrError ?? 'Hata') : obs?.barcodeValue ? `Barkod: ${obs.barcodeValue}` : hasAnySignal ? `Kod: ${obs?.codeText ?? '—'} · Güven: %${obs?.ocrConfidence ?? 0}` : 'Barkod veya metin aranıyor',
    },
    {
      step: 5, id: 'grammar', titleTr: 'Katalog Grameri & Nitelik', methodTr: 'GTIN · PP Profil · Ölçü',
      state: !cameraActive ? 'idle' : isObserving ? 'running' : hasIdentifier ? 'passed' : 'idle',
      detailTr: grammarDetail,
    },
    {
      step: 6, id: 'ai_compare', titleTr: 'Akıllı Sıralı Eşleştirme', methodTr: 'Barkod → Kod → Ürün Adı',
      state: !match ? 'idle' : match.hasConflict ? 'blocked' : match.autoSelectAllowed ? 'passed' : match.candidates.length > 0 ? 'warning' : 'idle',
      detailTr: match ? match.explanation : 'Eşleştirme bekleniyor',
    },
    {
      step: 7, id: 'dispatch', titleTr: sessionMode === 'single' ? 'Tekli Ürün Kilidi' : 'Çoklu Otomatik Ekleme', methodTr: 'Tek Sinyal Yeterli + Korumalı',
      state: !match ? 'idle' : match.autoSelectAllowed ? 'passed' : match.hasConflict ? 'blocked' : match.candidates.length > 0 ? 'warning' : 'idle',
      detailTr: match?.autoSelectAllowed
        ? `${match.selected?.productCode} otomatik eşleşti`
        : match?.candidates.length ? 'Birden fazla aday — seçim bekleniyor' : 'Yeni taramaya hazır',
    },
  ];
}
