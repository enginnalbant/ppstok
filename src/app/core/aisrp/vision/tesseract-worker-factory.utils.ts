/**
 * Tesseract.js v7 Shared Worker Manager & Serialized Profiled OCR Queue.
 * Lifecycle: UNINITIALIZED -> INITIALIZING -> READY <-> PROCESSING -> FAILED / DISPOSED.
 * Uses official v7 array-language API (['tur', 'eng']), timeout guard, controlled retry,
 * and stale-job cancellation so obsolete frames never mutate a newer session.
 */

export type OcrWorkerLifecycle = 'UNINITIALIZED' | 'INITIALIZING' | 'READY' | 'PROCESSING' | 'FAILED' | 'DISPOSED';
export type OcrEngineStatus = 'idle' | 'loading' | 'ready' | 'recognizing' | 'error';
export type OcrProfile = 'stock_code' | 'product_name' | 'barcode_text' | 'full_label';
export interface SmartOcrWorker {
  recognize(image: unknown): Promise<{ data?: { text?: string; confidence?: number } }>;
  setParameters?(params: Record<string, string | number>): Promise<unknown>;
  terminate(): Promise<unknown>;
}
export type CreateWorkerFn = (langs?: string | string[], oem?: number, options?: Record<string, unknown>) => Promise<SmartOcrWorker>;
export interface OcrWorkerSnapshot { readonly lifecycle: OcrWorkerLifecycle; readonly progress: number; readonly initDurationMs: number; readonly retryCount: number; readonly lastError: string | null; }
export interface AcquireWorkerOptions { readonly loader?: () => Promise<CreateWorkerFn | null>; readonly timeoutMs?: number; readonly onProgress?: (pct: number) => void; }

const TESSERACT_CDN_UMD = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';
const TESSERACT_WORKER_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js';
const TESSERACT_CORE_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0';
const DEFAULT_INIT_TIMEOUT_MS = 20000;
const PROFILE_PARAMS: Readonly<Record<OcrProfile, Record<string, string>>> = {
  stock_code: { tessedit_pageseg_mode: '7', tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/' },
  barcode_text: { tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-' },
  product_name: { tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' },
  full_label: { tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' },
};

let cachedWorker: SmartOcrWorker | null = null;
let initPromise: Promise<{ worker: SmartOcrWorker | null; error?: string; initDurationMs: number }> | null = null;
let recognitionChain: Promise<unknown> = Promise.resolve();
let lifecycle: OcrWorkerLifecycle = 'UNINITIALIZED';
let progressPct = 0; let lastInitDurationMs = 0; let retryCount = 0;
let lastError: string | null = null; let lastProfile: OcrProfile | null = null;

/** Extracts createWorker from ESM, CommonJS default, double-default, or globalThis.Tesseract. */
export function extractCreateWorkerFn(mod: unknown, globalObj: unknown = typeof globalThis !== 'undefined' ? globalThis : undefined): CreateWorkerFn | null {
  const m = mod as Record<string, unknown> | null | undefined;
  const def = m?.['default'] as Record<string, unknown> | undefined;
  const def2 = def?.['default'] as Record<string, unknown> | undefined;
  const tess = m?.['Tesseract'] as Record<string, unknown> | undefined;
  const glob = (globalObj as Record<string, unknown> | undefined)?.['Tesseract'] as Record<string, unknown> | undefined;
  for (const fn of [m?.['createWorker'], def?.['createWorker'], def2?.['createWorker'], tess?.['createWorker'], glob?.['createWorker']]) {
    if (typeof fn === 'function') return fn as CreateWorkerFn;
  }
  return null;
}

async function loadTesseractUmdFallback(): Promise<CreateWorkerFn | null> {
  if (typeof document === 'undefined') return null;
  const existing = extractCreateWorkerFn(null);
  if (existing) return existing;
  try {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = TESSERACT_CDN_UMD; script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Tesseract CDN betiği yüklenemedi.'));
      document.head.appendChild(script);
    });
    return extractCreateWorkerFn(null);
  } catch { return null; }
}

export async function resolveTesseractCreateWorker(): Promise<CreateWorkerFn | null> {
  try {
    const fn = extractCreateWorkerFn(await import('tesseract.js'));
    if (fn) return fn;
  } catch { /* fall through to UMD CDN */ }
  return loadTesseractUmdFallback();
}

export function getOcrWorkerSnapshot(): OcrWorkerSnapshot {
  return { lifecycle, progress: progressPct, initDurationMs: lastInitDurationMs, retryCount, lastError };
}

export function getOcrEngineStatus(): OcrEngineStatus {
  if (lifecycle === 'INITIALIZING') return 'loading';
  if (lifecycle === 'READY') return 'ready';
  if (lifecycle === 'PROCESSING') return 'recognizing';
  if (lifecycle === 'FAILED') return 'error';
  return 'idle';
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return Promise.race([
    promise.finally(() => { if (timer) clearTimeout(timer); }),
    new Promise<T>((_, rej) => { timer = setTimeout(() => rej(new Error(message)), timeoutMs); }),
  ]);
}

/** Lazily initializes one shared Tesseract.js v7 worker (['tur','eng']); never caches failures. */
export async function acquireSmartOcrWorker(
  loaderOrOpts?: (() => Promise<CreateWorkerFn | null>) | AcquireWorkerOptions
): Promise<{ worker: SmartOcrWorker | null; error?: string; initDurationMs: number }> {
  const opts: AcquireWorkerOptions = typeof loaderOrOpts === 'function' ? { loader: loaderOrOpts } : (loaderOrOpts ?? {});
  const loader = opts.loader ?? resolveTesseractCreateWorker;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_INIT_TIMEOUT_MS;
  if (cachedWorker && (lifecycle === 'READY' || lifecycle === 'PROCESSING')) {
    return { worker: cachedWorker, initDurationMs: lastInitDurationMs };
  }
  if (!initPromise) {
    const started = Date.now();
    lifecycle = 'INITIALIZING'; progressPct = 5; lastError = null;
    initPromise = (async () => {
      const createWorker = await withTimeout(loader(), timeoutMs, 'Tesseract modülü zaman aşımına uğradı.');
      if (!createWorker) throw new Error('OCR motoru (Tesseract createWorker) çözümlenemedi; ağ/CSP bağlantısını kontrol edin.');
      const logger = (m: { progress?: number }) => {
        if (typeof m?.progress === 'number') { progressPct = Math.round(m.progress * 100); opts.onProgress?.(progressPct); }
      };
      const cdnOpts = { workerPath: TESSERACT_WORKER_CDN, corePath: TESSERACT_CORE_CDN, logger };
      try {
        cachedWorker = await withTimeout(createWorker(['tur', 'eng'], 1, cdnOpts), timeoutMs, 'OCR dil dosyaları (tur+eng) zaman aşımına uğradı.');
      } catch {
        try {
          cachedWorker = await withTimeout(createWorker(['tur', 'eng'], 1, { logger }), timeoutMs, 'OCR yerel başlatma zaman aşımına uğradı.');
        } catch {
          cachedWorker = await withTimeout(createWorker(['eng'], 1, { logger }), timeoutMs, 'OCR İngilizce yedeği başlatılamadı.');
        }
      }
      lastInitDurationMs = Date.now() - started; progressPct = 100; lifecycle = 'READY'; lastProfile = null;
      return { worker: cachedWorker, initDurationMs: lastInitDurationMs };
    })().catch(err => {
      lifecycle = 'FAILED'; initPromise = null; cachedWorker = null; retryCount++;
      lastInitDurationMs = Date.now() - started;
      lastError = err instanceof Error ? err.message : 'OCR çalışanı başlatılamadı.';
      return { worker: null, error: lastError, initDurationMs: lastInitDurationMs };
    });
  }
  return initPromise;
}

/** Runs OCR passes strictly sequentially with optional profile parameters and stale-job cancellation. */
export async function runSerializedOcrPass(
  worker: SmartOcrWorker,
  image: unknown,
  options?: { profile?: OcrProfile; isStale?: () => boolean }
): Promise<{ text: string; confidence: number; durationMs: number; cancelled: boolean }> {
  const task = recognitionChain.then(async () => {
    if (options?.isStale?.()) return { text: '', confidence: 0, durationMs: 0, cancelled: true };
    const started = Date.now();
    lifecycle = 'PROCESSING';
    try {
      const profile = options?.profile ?? 'full_label';
      if (worker.setParameters && profile !== lastProfile) {
        await worker.setParameters(PROFILE_PARAMS[profile]).catch(() => undefined);
        lastProfile = profile;
      }
      const res = await worker.recognize(image);
      if (options?.isStale?.()) return { text: '', confidence: 0, durationMs: Date.now() - started, cancelled: true };
      return { text: res?.data?.text?.trim() ?? '', confidence: Math.round(res?.data?.confidence ?? 0), durationMs: Date.now() - started, cancelled: false };
    } finally {
      lifecycle = cachedWorker ? 'READY' : 'UNINITIALIZED';
    }
  });
  recognitionChain = task.catch(() => undefined);
  return task;
}

export function warmSmartOcrWorker(): void { void acquireSmartOcrWorker().catch(() => undefined); }

export async function disposeSmartOcrWorker(): Promise<void> {
  const w = cachedWorker;
  cachedWorker = null; initPromise = null; lastProfile = null; progressPct = 0; lifecycle = 'DISPOSED';
  if (w) await w.terminate().catch(() => undefined);
}
