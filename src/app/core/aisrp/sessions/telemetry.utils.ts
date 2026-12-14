import type {
  AisrpTelemetrySnapshot,
  AisrpTelemetrySpan,
  ProductResolutionResult
} from '../../../models';

const MAX_RECENT_SPANS = 50;

function roundMs(value: number): number {
  return Math.max(0, Math.round(value * 100) / 100);
}

function updateRollingAverage(prevAvg: number, prevCount: number, sample: number): number {
  if (!Number.isFinite(sample) || sample < 0) return prevAvg;
  const totalCount = prevCount + 1;
  return roundMs((prevAvg * prevCount + sample) / totalCount);
}

export function createTelemetrySnapshot(): AisrpTelemetrySnapshot {
  return {
    cameraInitMs: 0,
    avgDecodeMs: 0,
    avgExactLookupMs: 0,
    avgAiResolveMs: 0,
    totalEvents: 0,
    exactMatches: 0,
    probableMatches: 0,
    ambiguousMatches: 0,
    unmatched: 0,
    invalidInputs: 0,
    duplicateSuppressed: 0,
    staleEventsRejected: 0,
    feedbackCount: 0,
    offlinePendingOps: 0,
    recentSpans: []
  };
}

export function recordSpan(
  snapshot: AisrpTelemetrySnapshot,
  name: string,
  durationMs: number,
  attributes: Record<string, string | number | boolean> = {},
  maxSpans = MAX_RECENT_SPANS,
  timestamp = Date.now()
): AisrpTelemetrySnapshot {
  const span: AisrpTelemetrySpan = {
    name,
    durationMs: roundMs(durationMs),
    timestamp,
    attributes: { ...attributes }
  };
  const cap = Math.max(1, maxSpans);
  const recentSpans = [...snapshot.recentSpans, span].slice(-cap);
  return { ...snapshot, recentSpans };
}

export function recordResolutionMetric(
  snapshot: AisrpTelemetrySnapshot,
  resolution: ProductResolutionResult,
  decodeDurationMs?: number
): AisrpTelemetrySnapshot {
  const prevTotal = snapshot.totalEvents;
  const exactCount = snapshot.exactMatches;
  const aiPrevCount = snapshot.probableMatches + snapshot.ambiguousMatches + snapshot.unmatched;

  const avgDecodeMs = decodeDurationMs !== undefined
    ? updateRollingAverage(snapshot.avgDecodeMs, prevTotal, decodeDurationMs)
    : snapshot.avgDecodeMs;
  const avgExactLookupMs = resolution.indexPath === 'exact'
    ? updateRollingAverage(snapshot.avgExactLookupMs, exactCount, resolution.latencyMs)
    : snapshot.avgExactLookupMs;
  const avgAiResolveMs = resolution.aiUsed || resolution.indexPath === 'hybrid_ai'
    ? updateRollingAverage(snapshot.avgAiResolveMs, aiPrevCount, resolution.latencyMs)
    : snapshot.avgAiResolveMs;

  const next: AisrpTelemetrySnapshot = {
    ...snapshot,
    avgDecodeMs,
    avgExactLookupMs,
    avgAiResolveMs,
    totalEvents: prevTotal + 1,
    exactMatches: snapshot.exactMatches + (resolution.status === 'exact_match' ? 1 : 0),
    probableMatches: snapshot.probableMatches + (resolution.status === 'probable_match' ? 1 : 0),
    ambiguousMatches: snapshot.ambiguousMatches + (resolution.status === 'ambiguous_match' ? 1 : 0),
    unmatched: snapshot.unmatched + (resolution.status === 'unmatched' ? 1 : 0),
    invalidInputs: snapshot.invalidInputs + (resolution.status === 'invalid_input' ? 1 : 0)
  };

  return recordSpan(next, 'aisrp.resolve', resolution.latencyMs, {
    status: resolution.status,
    indexPath: resolution.indexPath,
    aiUsed: resolution.aiUsed,
    confidence: resolution.confidence
  });
}

export function recordDuplicateSuppressed(
  snapshot: AisrpTelemetrySnapshot,
  count = 1
): AisrpTelemetrySnapshot {
  const delta = Math.max(0, Math.floor(count));
  return delta === 0 ? snapshot : { ...snapshot, duplicateSuppressed: snapshot.duplicateSuppressed + delta };
}

export function recordStaleRejected(
  snapshot: AisrpTelemetrySnapshot,
  count = 1
): AisrpTelemetrySnapshot {
  const delta = Math.max(0, Math.floor(count));
  return delta === 0 ? snapshot : { ...snapshot, staleEventsRejected: snapshot.staleEventsRejected + delta };
}

export function recordCameraInitMetric(
  snapshot: AisrpTelemetrySnapshot,
  durationMs: number,
  backend = 'unknown'
): AisrpTelemetrySnapshot {
  const next: AisrpTelemetrySnapshot = { ...snapshot, cameraInitMs: roundMs(durationMs) };
  return recordSpan(next, 'aisrp.camera.init', durationMs, { backend });
}

export function recordFeedbackMetric(
  snapshot: AisrpTelemetrySnapshot,
  offlinePendingOps?: number
): AisrpTelemetrySnapshot {
  const next: AisrpTelemetrySnapshot = {
    ...snapshot,
    feedbackCount: snapshot.feedbackCount + 1,
    offlinePendingOps: offlinePendingOps ?? snapshot.offlinePendingOps
  };
  return recordSpan(next, 'aisrp.feedback.recorded', 0, {
    feedbackCount: next.feedbackCount,
    offlinePendingOps: next.offlinePendingOps
  });
}

export function setOfflinePendingOps(
  snapshot: AisrpTelemetrySnapshot,
  offlinePendingOps: number
): AisrpTelemetrySnapshot {
  return { ...snapshot, offlinePendingOps: Math.max(0, Math.floor(offlinePendingOps)) };
}
