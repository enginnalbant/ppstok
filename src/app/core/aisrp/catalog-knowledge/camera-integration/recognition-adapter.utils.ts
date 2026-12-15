/** Phase 8: Knowledge-Aware Camera Recognition Adapter (barcode/QR/OCR/name -> shared catalog identity). */
import type { CatalogAiKnowledgeGateway, GatewayResolution } from '../ai/knowledge-gateway.utils';

export type RecognitionChannel = 'barcode' | 'qr' | 'ocr' | 'label' | 'hid' | 'manual' | 'image';

export interface CameraRecognitionInput {
  readonly eventId: string;
  readonly sessionId: string;
  readonly sequence: number;
  readonly channel: RecognitionChannel;
  readonly rawValue: string;
  readonly mode: 'single' | 'sequential';
}

export interface CameraRecognitionOutput {
  readonly eventId: string;
  readonly sessionId: string;
  readonly sequence: number;
  readonly channel: RecognitionChannel;
  readonly resolution: GatewayResolution;
  /** True only when an exact verified match is found; unverified AI suggestions can never trigger stock ops. */
  readonly safeForAutoStockAction: boolean;
  readonly nextAction: 'open_product_inspector' | 'add_to_session_list' | 'request_user_confirmation' | 'mark_unresolved';
}

export function resolveCameraRecognition(
  input: CameraRecognitionInput,
  gateway: CatalogAiKnowledgeGateway,
): CameraRecognitionOutput {
  let resolution = gateway.resolve(input.rawValue);

  // Real-world label observation (image.png): 12-digit numeric barcode without "PP" prefix (e.g. 020101010000 -> PP020101010000).
  // Never auto-accepted as exact; surfaced as a confirmation-required candidate.
  if (resolution.status !== 'exact_match' && /^\d{12}$/.test(input.rawValue.trim())) {
    const prefixed = gateway.resolve(`PP${input.rawValue.trim()}`);
    if (prefixed.status === 'exact_match' && prefixed.selected) {
      resolution = {
        status: 'probable_match',
        selected: prefixed.selected,
        candidates: [{ record: prefixed.selected, score: 0.9, evidence: ['missing_pp_prefix_barcode_candidate'] }],
        usedAiReranker: false,
        requiresConfirmation: true,
      };
    }
  }

  const safeForAutoStockAction = resolution.status === 'exact_match' && !resolution.requiresConfirmation;
  let nextAction: CameraRecognitionOutput['nextAction'] = 'mark_unresolved';
  if (safeForAutoStockAction) {
    nextAction = input.mode === 'single' ? 'open_product_inspector' : 'add_to_session_list';
  } else if (resolution.candidates.length > 0) {
    nextAction = 'request_user_confirmation';
  }

  return {
    eventId: input.eventId,
    sessionId: input.sessionId,
    sequence: input.sequence,
    channel: input.channel,
    resolution,
    safeForAutoStockAction,
    nextAction,
  };
}
