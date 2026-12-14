export interface HidScannerConfig {
  maxInterKeyMs: number;
  minLength: number;
  maxLength: number;
  terminators: readonly string[];
}
export interface HidKeyEvent { key: string; timestamp: number; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean; }
export interface HidScanPayload {
  rawValue: string;
  normalizedValue: string;
  startedAt: number;
  completedAt: number;
  durationMs: number;
  avgInterKeyMs: number;
  terminator: string;
}
export interface HidScannerState { buffer: string; startedAt: number; lastKeyAt: number; keyCount: number; totalGapMs: number; }

export const DEFAULT_HID_SCANNER_CONFIG: HidScannerConfig = {
  maxInterKeyMs: 60,
  minLength: 3,
  maxLength: 256,
  terminators: ['Enter', 'Tab']
};

const IGNORED_KEYS = new Set([
  'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock', 'Dead', 'Unidentified', 'Process'
]);

export function createHidScannerState(): HidScannerState {
  return { buffer: '', startedAt: 0, lastKeyAt: 0, keyCount: 0, totalGapMs: 0 };
}

export function normalizeHidPayload(raw: string): string {
  // Preserve leading zeros and internal GS (\u001d); trim outer whitespace/newlines.
  return raw.replace(/^[\r\n\t ]+|[\r\n\t ]+$/g, '');
}

export function processHidKeystroke(
  state: HidScannerState,
  event: HidKeyEvent,
  overrides?: Partial<HidScannerConfig>
): { state: HidScannerState; payload: HidScanPayload | null } {
  const cfg: HidScannerConfig = { ...DEFAULT_HID_SCANNER_CONFIG, ...overrides };
  const ts = Number.isFinite(event.timestamp) ? event.timestamp : Date.now();
  if (IGNORED_KEYS.has(event.key)) return { state, payload: null };
  if ((event.ctrlKey || event.altKey || event.metaKey) && event.key !== ']') {
    return { state: createHidScannerState(), payload: null };
  }

  if (cfg.terminators.includes(event.key)) {
    const gap = state.keyCount > 0 ? ts - state.lastKeyAt : Number.POSITIVE_INFINITY;
    const normalized = normalizeHidPayload(state.buffer);
    const valid = state.keyCount >= cfg.minLength && normalized.length >= cfg.minLength && gap >= 0 && gap <= cfg.maxInterKeyMs;
    if (!valid) return { state: createHidScannerState(), payload: null };
    const avgInterKeyMs = state.keyCount > 1 ? Math.round((state.totalGapMs / (state.keyCount - 1)) * 100) / 100 : 0;
    return {
      state: createHidScannerState(),
      payload: {
        rawValue: state.buffer,
        normalizedValue: normalized,
        startedAt: state.startedAt,
        completedAt: ts,
        durationMs: Math.max(0, ts - state.startedAt),
        avgInterKeyMs,
        terminator: event.key
      }
    };
  }

  const char = event.ctrlKey && event.key === ']' ? '\u001d' : event.key.length === 1 ? event.key : '';
  if (!char) return { state: createHidScannerState(), payload: null };
  const gap = state.keyCount > 0 ? ts - state.lastKeyAt : 0;
  if (state.keyCount === 0 || gap < 0 || gap > cfg.maxInterKeyMs) {
    return { state: { buffer: char, startedAt: ts, lastKeyAt: ts, keyCount: 1, totalGapMs: 0 }, payload: null };
  }
  if (state.buffer.length >= cfg.maxLength) return { state: createHidScannerState(), payload: null };
  return {
    state: {
      buffer: state.buffer + char,
      startedAt: state.startedAt,
      lastKeyAt: ts,
      keyCount: state.keyCount + 1,
      totalGapMs: state.totalGapMs + gap
    },
    payload: null
  };
}

export class HidScannerBuffer {
  private state: HidScannerState = createHidScannerState();
  private readonly config: HidScannerConfig;

  constructor(config?: Partial<HidScannerConfig>) {
    this.config = { ...DEFAULT_HID_SCANNER_CONFIG, ...config };
  }

  feed(event: HidKeyEvent): HidScanPayload | null {
    const next = processHidKeystroke(this.state, event, this.config);
    this.state = next.state;
    return next.payload;
  }

  reset(): void { this.state = createHidScannerState(); }
  getPendingBuffer(): string { return this.state.buffer; }
  isCapturing(now: number = Date.now()): boolean {
    return this.state.keyCount > 0 && now - this.state.lastKeyAt <= this.config.maxInterKeyMs;
  }
}
