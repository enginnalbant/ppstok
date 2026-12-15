/**
 * Structured Diagnostic Telemetry & Performance Profiler for AISRP Recognition Pipeline.
 * Guarantees ordered event tracing (sessionId, eventId, sequence, frameId) and
 * per-stage latency telemetry without unbounded memory growth.
 */

export type DiagnosticStatus = 'success' | 'warning' | 'failure' | 'skipped';

export type DiagnosticStage =
  | 'camera_init'
  | 'video_play'
  | 'native_decode'
  | 'zxing_decode'
  | 'ocr_worker_init'
  | 'ocr_recognize'
  | 'label_localize'
  | 'catalog_lookup'
  | 'product_match'
  | 'session_dispatch';

export interface DiagnosticTraceEntry {
  readonly sessionId: string;
  readonly eventId: string;
  readonly sequence: number;
  readonly frameId: number;
  readonly component: string;
  readonly processingStage: DiagnosticStage;
  readonly timestamp: number;
  readonly durationMs: number;
  readonly status: DiagnosticStatus;
  readonly errorCode?: string;
  readonly errorMessage: string;
  readonly recoveryAction?: string;
}

export interface StagePerformanceMetrics {
  readonly cameraInitMs: number;
  readonly videoPlayMs: number;
  readonly nativeDecodeMs: number;
  readonly zxingDecodeMs: number;
  readonly ocrWorkerInitMs: number;
  readonly ocrRecognizeMs: number;
  readonly labelLocalizeMs: number;
  readonly catalogLookupMs: number;
  readonly productMatchMs: number;
  readonly sessionDispatchMs: number;
  readonly decodeCount: number;
  readonly ocrCount: number;
}

export const INITIAL_STAGE_METRICS: StagePerformanceMetrics = {
  cameraInitMs: 0,
  videoPlayMs: 0,
  nativeDecodeMs: 0,
  zxingDecodeMs: 0,
  ocrWorkerInitMs: 0,
  ocrRecognizeMs: 0,
  labelLocalizeMs: 0,
  catalogLookupMs: 0,
  productMatchMs: 0,
  sessionDispatchMs: 0,
  decodeCount: 0,
  ocrCount: 0,
};

const MAX_TRACE_ENTRIES = 80;

export class DiagnosticSessionTracker {
  private sequence = 0;
  private frameCounter = 0;
  readonly sessionId: string;

  constructor(sessionId = `aisrp-sess-${Date.now()}`) {
    this.sessionId = sessionId;
  }

  nextFrameId(): number {
    return ++this.frameCounter;
  }

  createEntry(input: {
    frameId?: number;
    component: string;
    processingStage: DiagnosticStage;
    durationMs: number;
    status: DiagnosticStatus;
    errorCode?: string;
    errorMessage: string;
    recoveryAction?: string;
  }): DiagnosticTraceEntry {
    const seq = ++this.sequence;
    return {
      sessionId: this.sessionId,
      eventId: `${this.sessionId}-ev-${seq}`,
      sequence: seq,
      frameId: input.frameId ?? this.frameCounter,
      component: input.component,
      processingStage: input.processingStage,
      timestamp: Date.now(),
      durationMs: Math.max(0, Math.round(input.durationMs)),
      status: input.status,
      errorCode: input.errorCode,
      errorMessage: input.errorMessage,
      recoveryAction: input.recoveryAction,
    };
  }
}

export function appendDiagnosticTrace(
  list: readonly DiagnosticTraceEntry[],
  entry: DiagnosticTraceEntry,
  maxEntries = MAX_TRACE_ENTRIES
): DiagnosticTraceEntry[] {
  const next = [...list, entry];
  return next.length > maxEntries ? next.slice(next.length - maxEntries) : next;
}

export function recordStageMetric(
  current: StagePerformanceMetrics,
  stage: DiagnosticStage,
  durationMs: number
): StagePerformanceMetrics {
  const ms = Math.max(0, Math.round(durationMs));
  switch (stage) {
    case 'camera_init': return { ...current, cameraInitMs: ms };
    case 'video_play': return { ...current, videoPlayMs: ms };
    case 'native_decode': return { ...current, nativeDecodeMs: ms, decodeCount: current.decodeCount + 1 };
    case 'zxing_decode': return { ...current, zxingDecodeMs: ms, decodeCount: current.decodeCount + 1 };
    case 'ocr_worker_init': return { ...current, ocrWorkerInitMs: ms };
    case 'ocr_recognize': return { ...current, ocrRecognizeMs: ms, ocrCount: current.ocrCount + 1 };
    case 'label_localize': return { ...current, labelLocalizeMs: ms };
    case 'catalog_lookup': return { ...current, catalogLookupMs: ms };
    case 'product_match': return { ...current, productMatchMs: ms };
    case 'session_dispatch': return { ...current, sessionDispatchMs: ms };
  }
}

/** Formats actionable Turkish diagnostic messages replacing generic failure banners. */
export function buildActionableDiagnosticMessage(code: string, detail?: string): { messageTr: string; recoveryTr?: string } {
  switch (code) {
    case 'BARCODE_NO_MATCH':
      return {
        messageTr: 'Barkod eşleşmedi; stok kodu aşamasına geçildi.',
        recoveryTr: 'Öncelik 2: Stok kodu OCR başlatılıyor',
      };
    case 'LABEL_BOUNDARY_FALLBACK':
      return {
        messageTr: 'Net etiket kenarlığı görülmedi; adaptif odak çerçevesi kullanılıyor.',
        recoveryTr: 'Aktif tarama alanından (ROI) tanıma sürdürülüyor',
      };
    case 'OCR_SKIPPED_BY_BARCODE':
      return {
        messageTr: `Barkod tekil ürünle eşleşti${detail ? ` (${detail})` : ''}; OCR atlandı.`,
        recoveryTr: 'Doğrudan oturum kilidine aktarıldı',
      };
    case 'OCR_WORKER_UNAVAILABLE':
      return {
        messageTr: detail ?? 'OCR çalışanı geçici olarak başlatılamadı; barkod okuma çalışmaya devam ediyor.',
        recoveryTr: 'Bir sonraki manuel taramada yeniden denenecek',
      };
    default:
      return { messageTr: detail ?? code };
  }
}
