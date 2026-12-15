export interface BarcodeConsensusState {
  readonly candidate: string | null;
  readonly consecutiveFrames: number;
}

export function createBarcodeConsensusState(): BarcodeConsensusState {
  return { candidate: null, consecutiveFrames: 0 };
}

export function advanceBarcodeConsensus(
  state: BarcodeConsensusState,
  signature: string | null,
  minimumFrames = 2
): { state: BarcodeConsensusState; confirmed: boolean } {
  if (!signature?.trim()) return { state: createBarcodeConsensusState(), confirmed: false };
  const consecutiveFrames = state.candidate === signature ? state.consecutiveFrames + 1 : 1;
  return {
    state: { candidate: signature, consecutiveFrames },
    confirmed: consecutiveFrames >= Math.max(2, minimumFrames)
  };
}