/**
 * Resilient Tesseract.js v7 Worker Factory & Serialized Recognition Queue.
 * Resolves CommonJS/ESM/esbuild interop shapes (mod.createWorker, mod.default.createWorker,
 * mod.default.default.createWorker, globalThis.Tesseract.createWorker) and falls back to
 * CDN UMD bundle + 'eng' language if 'tur+eng' traineddata is unreachable.
 */

export interface SmartOcrWorker {
  recognize(image: unknown): Promise<{ data?: { text?: string; confidence?: number } }>;
  setParameters?(params: Record<string, string | number>): Promise<unknown>;
  terminate(): Promise<unknown>;
}

export type CreateWorkerFn = (
  langs?: string | string[],
  oem?: number,
  options?: Record<string, unknown>
) => Promise<SmartOcrWorker>;

export type OcrEngineStatus = 'idle' | 'loading' | 'ready' | 'recognizing' | 'error';

const TESSERACT_CDN_UMD = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';
const TESSERACT_WORKER_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js';
const TESSERACT_CORE_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0';

let cachedWorker: SmartOcrWorker | null = null;
let initPromise: Promise<{ worker: SmartOcrWorker | null; error?: string }> | null = null;
let recognitionChain: Promise<unknown> = Promise.resolve();
let currentStatus: OcrEngineStatus = 'idle';

/** Extracts createWorker from any ESM/CJS/esbuild module wrapper or globalThis.Tesseract. */
export function extractCreateWorkerFn(mod: unknown, globalObj: unknown = typeof globalThis !== 'undefined' ? globalThis : undefined): CreateWorkerFn | null {
  const m = mod as Record<string, unknown> | null | undefined;
  const def = m?.['default'] as Record<string, unknown> | undefined;
  const def2 = def?.['default'] as Record<string, unknown> | undefined;
  const tess = m?.['Tesseract'] as Record<string, unknown> | undefined;
  const glob = (globalObj as Record<string, unknown> | undefined)?.['Tesseract'] as Record<string, unknown> | undefined;

  const candidates = [
    m?.['createWorker'],
    def?.['createWorker'],
    def2?.['createWorker'],
    tess?.['createWorker'],
    glob?.['createWorker'],
  ];
  for (const fn of candidates) {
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
      script.src = TESSERACT_CDN_UMD;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Tesseract CDN betiği yüklenemedi.'));
      document.head.appendChild(script);
    });
    return extractCreateWorkerFn(null);
  } catch {
    return null;
  }
}

export async function resolveTesseractCreateWorker(): Promise<CreateWorkerFn | null> {
  try {
    const mod = await import('tesseract.js');
    const fn = extractCreateWorkerFn(mod);
    if (fn) return fn;
  } catch {
    // Fall through to UMD CDN fallback
  }
  return loadTesseractUmdFallback();
}

export function getOcrEngineStatus(): OcrEngineStatus {
  return currentStatus;
}

/** Lazily initializes and caches a single Tesseract worker; never caches failed promises. */
export async function acquireSmartOcrWorker(
  loader: () => Promise<CreateWorkerFn | null> = resolveTesseractCreateWorker
): Promise<{ worker: SmartOcrWorker | null; error?: string }> {
  if (cachedWorker) return { worker: cachedWorker };
  if (!initPromise) {
    currentStatus = 'loading';
    initPromise = (async () => {
      const createWorker = await loader();
      if (!createWorker) {
        currentStatus = 'error';
        initPromise = null;
        return { worker: null, error: 'OCR motoru (Tesseract createWorker) yüklenemedi; ağ bağlantısını kontrol edin.' };
      }
      const opts = { workerPath: TESSERACT_WORKER_CDN, corePath: TESSERACT_CORE_CDN };
      try {
        cachedWorker = await createWorker('tur+eng', 1, opts);
      } catch {
        // Graceful fallback: retry with default options, then 'eng' only
        try {
          cachedWorker = await createWorker('tur+eng');
        } catch {
          cachedWorker = await createWorker('eng');
        }
      }
      currentStatus = 'ready';
      return { worker: cachedWorker };
    })().catch(err => {
      currentStatus = 'error';
      initPromise = null;
      cachedWorker = null;
      return { worker: null, error: err instanceof Error ? err.message : 'OCR çalışanı başlatılamadı.' };
    });
  }
  return initPromise;
}

/** Runs OCR passes strictly sequentially on the shared worker to prevent WASM memory/race crashes. */
export async function runSerializedOcrPass(
  worker: SmartOcrWorker,
  image: unknown
): Promise<{ text: string; confidence: number }> {
  const task = recognitionChain.then(async () => {
    currentStatus = 'recognizing';
    try {
      const res = await worker.recognize(image);
      return {
        text: res?.data?.text?.trim() ?? '',
        confidence: Math.round(res?.data?.confidence ?? 0),
      };
    } finally {
      currentStatus = cachedWorker ? 'ready' : 'idle';
    }
  });
  recognitionChain = task.catch(() => undefined);
  return task;
}

export function warmSmartOcrWorker(): void {
  void acquireSmartOcrWorker().catch(() => undefined);
}

export async function disposeSmartOcrWorker(): Promise<void> {
  const w = cachedWorker;
  cachedWorker = null;
  initPromise = null;
  currentStatus = 'idle';
  if (w) await w.terminate().catch(() => undefined);
}
