/**
 * 5-Axis AI Evidence Comparator & Actionable Live Pipeline Telemetry Engine (Phases I, V, VII).
 * Classifies unneeded stages as 'skipped' (NOT_REQUIRED) when Priority 1 Barcode succeeds,
 * reflects operator-confirmed lock states accurately, and provides actionable Turkish diagnostics.
 */
import type { StokKarti } from '../../../models';
import { canonicalSku, scoreNameSimilarity } from '../recognition/visual-signal-parser.utils';
import type { VisualLabelObservation, VisualMatchResult } from '../recognition/visual-stock-matcher.utils';
import { extractTechnicalAttributes } from '../catalog-knowledge/attributes/attribute-intelligence.utils';
import { familyFor, profileOf } from '../catalog-knowledge/code-intelligence/code-grammar.utils';
import { canonicalizeCode } from '../catalog-knowledge/ingestion/catalog-ingest.utils';
import type { LockMachineSnapshot } from '../sessions/lock-state-machine.utils';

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

export type PipelineStageState = 'idle' | 'running' | 'passed' | 'skipped' | 'warning' | 'blocked';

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
  const codeScore = match.extractedCode ? (pCode === match.extractedCode ? 100 : pCode.includes(match.extractedCode) ? 75 : 0) : 0;
  const barcodeScore = match.validBarcode ? (pCode === match.validBarcode || canonicalSku(product.barcode ?? '') === match.validBarcode ? 100 : 0) : 0;
  const nameScore = obs.nameText ? Math.round(scoreNameSimilarity(obs.nameText, product.productName) * 100) : 0;

  const qAttrs = extractTechnicalAttributes([obs.nameText, obs.rawFrameText].filter(Boolean).join(' '));
  const pAttrs = extractTechnicalAttributes(product.productName);
  const attributeScore = qAttrs.length > 0
    ? Math.round((qAttrs.filter(qa => pAttrs.some(pa => pa.key === qa.key && pa.normalizedValue === qa.normalizedValue)).length / qAttrs.length) * 100)
    : 0;

  const qFam = match.extractedCode ? familyFor(profileOf(canonicalizeCode(match.extractedCode))) : null;
  const pFam = familyFor(profileOf(canonicalizeCode(product.productCode)));
  const familyScore = qFam && pFam && qFam === pFam ? 100 : 0;

  const totalScore = Math.min(100, Math.round(
    Math.max(codeScore, barcodeScore) * 0.55 + nameScore * 0.30 + attributeScore * 0.10 + familyScore * 0.05
  ));
  return { product, codeScore, barcodeScore, nameScore, attributeScore, familyScore, totalScore, verdictTr: totalScore >= 90 ? 'Doğrulandı' : totalScore >= 70 ? 'Güçlü Aday' : 'Düşük Uyum' };
}

export function buildAiComparisonReport(obs: VisualLabelObservation, match: VisualMatchResult): AiComparisonReport {
  const rows = match.candidates.slice(0, 4).map(c => scoreCandidateAxes(c.product, obs, match));
  if (match.hasConflict) {
    return { rows, winnerSummaryTr: 'OCR düzeltmesi ile ürün adı uyuşmadı — operatör onayı bekleniyor.', decisionRuleTr: 'Kural: Belirsiz OCR düzeltmelerinde rastgele seçim engellenir.' };
  }
  if (match.autoSelectAllowed && match.selected) {
    return { rows, winnerSummaryTr: `${match.selected.productCode} · ${match.selected.productName} (${match.matchedStage?.toUpperCase() ?? 'EŞLEŞME'}) ile doğrulandı.`, decisionRuleTr: 'Kural: 1. Barkod → 2. Stok Kodu → 3. Ürün Adı sırasıyla tek geçerli sinyal yeterlidir.' };
  }
  if (rows.length > 0) {
    return { rows, winnerSummaryTr: `${rows.length} yakın aday bulundu; onayınız bekleniyor.`, decisionRuleTr: 'Kural: Yakın adaylarda rastgele seçim yapılmaz, operatör seçer.' };
  }
  return { rows: [], winnerSummaryTr: 'Kamerada mevcut stoklarla eşleşen geçerli tanımlayıcı yok.', decisionRuleTr: 'Kural: Sıfır rastgele stok — kanıtsız tarama boş döner.' };
}

export function buildLivePipelineStages(ctx: {
  cameraActive: boolean;
  isBlurry: boolean;
  isObserving: boolean;
  obs: VisualLabelObservation | null;
  match: VisualMatchResult | null;
  sessionMode: 'single' | 'sequential';
  lockState?: LockMachineSnapshot | null;
  scanPaused?: boolean;
}): PipelineStageStatus[] {
  const { cameraActive, isBlurry, obs, match, sessionMode, lockState, scanPaused } = ctx;
  const barcodeFastWin = match?.matchedStage === 'barcode' && Boolean(match.selected);
  const codeWin = match?.matchedStage === 'code' && Boolean(match.selected);
  const isLocked = lockState?.state === 'LOCKED' && Boolean(lockState.lockedProduct);
  const isObserving = ctx.isObserving && !isLocked && !scanPaused;
  const hasOcrErr = Boolean(obs?.ocrError);
  const hasAnySignal = Boolean(obs?.barcodeValue || obs?.codeText || obs?.nameText);

  const layoutState: PipelineStageState = !cameraActive ? 'idle' : barcodeFastWin ? 'skipped' : isObserving ? 'running' : obs ? 'passed' : 'idle';
  const layoutDetail = !obs
    ? 'Etiket hizalama bekleniyor'
    : barcodeFastWin
      ? 'Barkod doğrudan eşleşti — etiket sınır tespiti atlandı'
      : obs.layoutDetected
        ? `Etiket bölgesi kilitlendi (${Math.max(1, obs.detectedRegionCount ?? 1)} bölge)`
        : 'Net kenarlık görülmedi — adaptif odak çerçevesi (ROI) kullanılıyor';

  const grammarState: PipelineStageState = !cameraActive ? 'idle' : barcodeFastWin ? 'skipped' : isObserving ? 'running' : (codeWin || match?.extractedName || match?.selected) ? 'passed' : 'idle';
  const grammarDetail = barcodeFastWin
    ? `Barkod (${match.validBarcode}) tekil eşleşti — gramer adımı gerekmedi`
    : match?.extractedCode
      ? `2. Stok kodu profili: ${match.extractedCode}`
      : match?.extractedName
        ? '3. Ürün adı ve teknik nitelikler ayrıştırıldı'
        : 'Barkod eşleşmezse stok kodu yedeğine geçilir';

  const dispatchState: PipelineStageState = isLocked
    ? 'passed'
    : !match ? 'idle' : match.autoSelectAllowed ? 'passed' : match.hasConflict ? 'blocked' : match.candidates.length > 0 ? 'warning' : 'idle';
  const dispatchDetail = isLocked
    ? `${lockState!.lockedProduct!.productCode} ${lockState!.lockSource === 'operator_confirmed' ? 'operatör onayıyla kilitlendi' : 'otomatik kilitlendi'}`
    : match?.autoSelectAllowed
      ? `${match.selected?.productCode} otomatik aktarıldı`
      : match?.candidates.length ? 'Yakın adaylar — operatör seçimi bekleniyor' : 'Yeni taramaya hazır';

  return [
    { step: 1, id: 'capture', titleTr: 'Kamera & Kare Seçimi', methodTr: '30/60 FPS + Odak', state: !cameraActive ? 'idle' : isBlurry ? 'warning' : 'passed', detailTr: !cameraActive ? 'Kamera kapalı' : isBlurry ? 'Bulanık kare atlandı — dokunarak odaklayın' : 'Net akış aktif' },
    { step: 2, id: 'preprocess', titleTr: 'Görüntü Ön İşleme', methodTr: 'Adaptif Kontrast + Otsu', state: !cameraActive ? 'idle' : barcodeFastWin ? 'skipped' : isObserving ? 'running' : obs ? 'passed' : 'idle', detailTr: barcodeFastWin ? 'Barkod doğrudan okundu — OCR ön işleme atlandı' : obs ? `Geçiş: ${obs.passUsed ?? 'roi'} (${obs.durationMs ?? 0}ms)` : 'Hazır' },
    { step: 3, id: 'layout', titleTr: 'Etiket Bölge Tespiti', methodTr: 'Çoklu / 10×3 ROI', state: layoutState, detailTr: layoutDetail },
    { step: 4, id: 'ocr_bc', titleTr: 'Barkod & OCR Motoru', methodTr: '1.Barkod → 2.Kod → 3.Ad', state: hasOcrErr ? 'blocked' : isObserving ? 'running' : hasAnySignal ? 'passed' : 'idle', detailTr: hasOcrErr ? (obs?.ocrError ?? 'OCR hatası') : barcodeFastWin ? `1. Barkod: ${match?.validBarcode} (OCR atlandı)` : hasAnySignal ? `Kod: ${obs?.codeText ?? '—'} · Güven: %${obs?.ocrConfidence ?? 0}` : 'Barkod veya metin bekleniyor' },
    { step: 5, id: 'grammar', titleTr: 'Katalog Grameri & Nitelik', methodTr: 'Çok Biçimli Profil + Ölçü', state: grammarState, detailTr: grammarDetail },
    { step: 6, id: 'ai_compare', titleTr: 'Öncelikli Eşleştirme', methodTr: 'Tek Sinyal Yeterli', state: !match ? 'idle' : isLocked ? 'passed' : match.hasConflict ? 'blocked' : match.autoSelectAllowed ? 'passed' : match.candidates.length > 0 ? 'warning' : 'idle', detailTr: isLocked ? `${lockState!.lockedProduct!.productCode} doğrulandı` : match ? match.explanation : 'Eşleştirme bekleniyor' },
    { step: 7, id: 'dispatch', titleTr: sessionMode === 'single' ? 'Tekli Ürün Kilidi' : 'Çoklu Otomatik Ekleme', methodTr: 'Durum Makinesi + Varlık', state: dispatchState, detailTr: dispatchDetail },
  ];
}
