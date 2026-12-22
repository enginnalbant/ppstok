export type QualityDimensionId =
  | 'task-clarity'
  | 'layout-hierarchy'
  | 'typography'
  | 'color-contrast'
  | 'glass-restraint'
  | 'motion-quality'
  | 'accessibility'
  | 'responsive-behavior'
  | 'operational-density'
  | 'performance';

export type CriticalReleaseGateId =
  | 'keyboard-path-complete'
  | 'readable-glass-fallback'
  | 'no-business-action-bypass'
  | 'no-severe-overflow'
  | 'no-unbounded-gpu-loop';

export interface DimensionScoreEntry {
  readonly dimension: QualityDimensionId;
  readonly score: number;
  readonly weight: number;
  readonly evidence: string;
  readonly remediationOwner?: string;
}

export interface CriticalGateWaiver {
  readonly owner: string;
  readonly reason: string;
  readonly expiresAtIso: string;
  readonly mitigation: string;
}

export interface CriticalGateEntry {
  readonly gate: CriticalReleaseGateId;
  readonly passed: boolean;
  readonly evidence: string;
  readonly waiver?: CriticalGateWaiver;
}

export interface ReleaseScorecardEvaluation {
  readonly releaseReady: boolean;
  readonly weightedScore: number;
  readonly blockedGates: readonly CriticalReleaseGateId[];
  readonly missingEvidenceDimensions: readonly QualityDimensionId[];
}

export const DEFAULT_DIMENSION_WEIGHTS: Readonly<Record<QualityDimensionId, number>> = {
  'task-clarity': 0.12,
  'layout-hierarchy': 0.10,
  typography: 0.08,
  'color-contrast': 0.10,
  'glass-restraint': 0.08,
  'motion-quality': 0.08,
  accessibility: 0.14,
  'responsive-behavior': 0.10,
  'operational-density': 0.10,
  performance: 0.10
};

function isWaiverValid(waiver: CriticalGateWaiver | undefined, nowMs: number): boolean {
  if (!waiver) return false;
  if (!waiver.owner.trim() || !waiver.reason.trim() || !waiver.mitigation.trim()) return false;
  const expiryMs = Date.parse(waiver.expiresAtIso);
  return Number.isFinite(expiryMs) && expiryMs > nowMs;
}

export function evaluateReleaseScorecard(
  dimensions: readonly DimensionScoreEntry[],
  gates: readonly CriticalGateEntry[],
  nowMs: number,
  minWeightedScore = 8.5
): ReleaseScorecardEvaluation {
  let weightedSum = 0;
  let totalWeight = 0;
  const missingEvidenceDimensions: QualityDimensionId[] = [];

  for (const entry of dimensions) {
    const clampedScore = Math.min(Math.max(entry.score, 0), 10);
    weightedSum += clampedScore * entry.weight;
    totalWeight += entry.weight;
    if (!entry.evidence.trim()) {
      missingEvidenceDimensions.push(entry.dimension);
    }
  }

  const weightedScore = totalWeight > 0 ? Math.round((weightedSum / totalWeight) * 100) / 100 : 0;
  const blockedGates: CriticalReleaseGateId[] = [];
  for (const g of gates) {
    if (!g.passed && !isWaiverValid(g.waiver, nowMs)) {
      blockedGates.push(g.gate);
    }
  }

  const releaseReady =
    blockedGates.length === 0 &&
    missingEvidenceDimensions.length === 0 &&
    dimensions.length === 10 &&
    gates.length === 5 &&
    weightedScore >= minWeightedScore;

  return { releaseReady, weightedScore, blockedGates, missingEvidenceDimensions };
}
