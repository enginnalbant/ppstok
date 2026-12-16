/**
 * Multi-frame stability consensus filter for live camera barcode decoding.
 * Eliminates 1-frame phantom/garbage ZXing decodes on noisy camera video streams.
 */
import type { BarcodeSymbology } from '../../../models';
import { isNonIdentifyingBarcode } from '../vision/barcopro-label-layout.utils';

export interface ConsensusSample {
  readonly rawValue: string;
  readonly symbology: BarcodeSymbology;
  readonly checkDigitValid: boolean;
  readonly timestampMs: number;
}

export interface ConsensusDecision {
  readonly accepted: boolean;
  readonly reason: 'confirmed' | 'awaiting_consensus' | 'rejected_non_identifying' | 'rejected_invalid_checksum';
  readonly hitCount: number;
  readonly requiredHits: number;
}

const AUROLIS_CODE_RE = /^PP[A-Z0-9-]{4,16}$/i;
const STRONG_CHECK_FORMATS = new Set<BarcodeSymbology>(['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'QR_CODE', 'DATA_MATRIX', 'GS1_DATAMATRIX']);

export class FrameConsensusTracker {
  private readonly windowMs: number;
  private readonly defaultRequiredHits: number;
  private history: ConsensusSample[] = [];

  constructor(options: { windowMs?: number; requiredHits?: number } = {}) {
    this.windowMs = options.windowMs ?? 900;
    this.defaultRequiredHits = options.requiredHits ?? 2;
  }

  observe(sample: ConsensusSample): ConsensusDecision {
    const raw = sample.rawValue.trim();
    if (!sample.checkDigitValid) {
      return { accepted: false, reason: 'rejected_invalid_checksum', hitCount: 0, requiredHits: this.defaultRequiredHits };
    }
    if (isNonIdentifyingBarcode(raw)) {
      return { accepted: false, reason: 'rejected_non_identifying', hitCount: 0, requiredHits: this.defaultRequiredHits };
    }

    const cutoff = sample.timestampMs - this.windowMs;
    this.history = this.history.filter(h => h.timestampMs >= cutoff);
    this.history.push({ ...sample, rawValue: raw });

    const key = `${sample.symbology}::${raw.toUpperCase()}`;
    const hitCount = this.history.filter(h => `${h.symbology}::${h.rawValue.toUpperCase()}` === key).length;
    const isStrongSelfChecked =
      (STRONG_CHECK_FORMATS.has(sample.symbology) && raw.length >= 8) ||
      (sample.symbology === 'CODE_128' && (AUROLIS_CODE_RE.test(raw) || raw.length >= 8));
    const requiredHits = isStrongSelfChecked ? 1 : this.defaultRequiredHits;

    if (hitCount >= requiredHits) {
      this.history = this.history.filter(h => `${h.symbology}::${h.rawValue.toUpperCase()}` !== key);
      return { accepted: true, reason: 'confirmed', hitCount, requiredHits };
    }
    return { accepted: false, reason: 'awaiting_consensus', hitCount, requiredHits };
  }

  reset(): void {
    this.history = [];
  }
}
