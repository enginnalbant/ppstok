export interface CameraLease { leaseId: string; ownerId: string; acquiredAt: number; deviceId?: string; }
export interface CameraLeaseAcquireResult { granted: boolean; lease?: CameraLease; activeOwnerId?: string; reason?: string; }
export interface CameraConstraintOptions { deviceId?: string; facingMode?: 'environment' | 'user'; highRes?: boolean; maxFps?: number; }
export interface NumericCapabilityRange { supported: boolean; min: number; max: number; step: number; current: number; }
export interface CameraTrackCapabilities {
  torch: boolean; zoom: NumericCapabilityRange; autofocus: boolean; manualFocus: NumericCapabilityRange;
  exposure: boolean; exposureCompensation: NumericCapabilityRange; maxFrameRate: number;
}
export interface AdaptiveFrameSchedulerOptions {
  minIntervalMs?: number; maxIntervalMs?: number; initialIntervalMs?: number;
  onFrame: () => Promise<void> | void; onVideoFrame?: () => void; onDroppedFrame?: (droppedTotal: number) => void;
}
export interface AdaptiveFrameScheduler {
  start(): void; stop(): void; isRunning(): boolean; isProcessing(): boolean;
  getIntervalMs(): number; getDroppedFrames(): number; triggerTick(): Promise<boolean>;
}
interface RangeCap { min?: number; max?: number; step?: number; }
interface ExtendedCaps { torch?: boolean; zoom?: RangeCap; focusMode?: string[]; focusDistance?: RangeCap; exposureMode?: string[]; exposureCompensation?: RangeCap; frameRate?: RangeCap; }
interface ExtendedSettings { zoom?: number; focusDistance?: number; exposureCompensation?: number; frameRate?: number; }
interface VideoWithRvfc { requestVideoFrameCallback?: (cb: () => void) => number; cancelVideoFrameCallback?: (id: number) => void; }

export const EMPTY_CAMERA_CAPABILITIES: CameraTrackCapabilities = {
  torch: false, zoom: { supported: false, min: 1, max: 1, step: 0.1, current: 1 },
  autofocus: false, manualFocus: { supported: false, min: 0, max: 0, step: 0.1, current: 0 },
  exposure: false, exposureCompensation: { supported: false, min: 0, max: 0, step: 0.1, current: 0 }, maxFrameRate: 30,
};

export class CameraLeaseManager {
  private active: (CameraLease & { onRevoke?: () => void }) | null = null;
  private seq = 0;

  acquire(ownerId: string, opts?: { deviceId?: string; preempt?: boolean; onRevoke?: () => void }): CameraLeaseAcquireResult {
    if (this.active && !opts?.preempt) {
      return { granted: false, activeOwnerId: this.active.ownerId, reason: `Camera already leased by ${this.active.ownerId}` };
    }
    if (this.active && opts?.preempt) { const prev = this.active.onRevoke; this.active = null; prev?.(); }
    const lease: CameraLease = { leaseId: `cam-lease-${++this.seq}`, ownerId, acquiredAt: Date.now(), deviceId: opts?.deviceId };
    this.active = { ...lease, onRevoke: opts?.onRevoke };
    return { granted: true, lease };
  }

  release(leaseId: string): boolean { if (!this.active || this.active.leaseId !== leaseId) return false; this.active = null; return true; }
  forceReleaseAll(): void { const prev = this.active?.onRevoke; this.active = null; prev?.(); }
  isOwner(leaseId: string): boolean { return this.active?.leaseId === leaseId; }
  getActiveLease(): CameraLease | null {
    return this.active ? { leaseId: this.active.leaseId, ownerId: this.active.ownerId, acquiredAt: this.active.acquiredAt, deviceId: this.active.deviceId } : null;
  }
}

export const globalCameraLeaseManager = new CameraLeaseManager();

export function buildCameraConstraints(options: CameraConstraintOptions = {}): MediaStreamConstraints {
  const maxFps = options.maxFps ?? 60;
  return {
    audio: false,
    video: {
      width: { ideal: options.highRes === false ? 1280 : 1920, min: 640 },
      height: { ideal: options.highRes === false ? 720 : 1080, min: 480 },
      frameRate: { ideal: maxFps, min: Math.min(30, maxFps) },
      ...(options.deviceId ? { deviceId: { exact: options.deviceId } } : { facingMode: { ideal: options.facingMode ?? 'environment' } }),
    },
  };
}

function toRange(cap: RangeCap | undefined, current: number | undefined, fallbackMin = 0, fallbackStep = 0.1): NumericCapabilityRange {
  const supported = Boolean(cap && typeof cap.max === 'number' && cap.max > (cap.min ?? fallbackMin));
  const min = cap?.min ?? fallbackMin;
  return { supported, min, max: cap?.max ?? min, step: cap?.step ?? fallbackStep, current: current ?? min };
}

export function probeCameraCapabilities(track: MediaStreamTrack | null | undefined): CameraTrackCapabilities {
  if (!track || typeof track.getCapabilities !== 'function') return { ...EMPTY_CAMERA_CAPABILITIES };
  const caps = (track.getCapabilities() ?? {}) as ExtendedCaps;
  const settings = (typeof track.getSettings === 'function' ? track.getSettings() : {}) as ExtendedSettings;
  const modes = Array.isArray(caps.focusMode) ? caps.focusMode : [];
  const manualRange = toRange(caps.focusDistance, settings.focusDistance, 0, 0.05);
  return {
    torch: Boolean(caps.torch),
    zoom: toRange(caps.zoom, settings.zoom, 1, 0.1),
    autofocus: modes.includes('continuous') || modes.includes('single-shot'),
    manualFocus: { ...manualRange, supported: manualRange.supported && modes.includes('manual') },
    exposure: Array.isArray(caps.exposureMode) && caps.exposureMode.length > 0,
    exposureCompensation: toRange(caps.exposureCompensation, settings.exposureCompensation, 0, 0.2),
    maxFrameRate: Math.round(caps.frameRate?.max ?? settings.frameRate ?? 30),
  };
}

export async function applyCameraTrackControl(
  track: MediaStreamTrack | null | undefined,
  control: {
    torch?: boolean; zoom?: number; focusMode?: string; focusDistance?: number;
    exposureMode?: string; exposureCompensation?: number; pointsOfInterest?: Array<{ x: number; y: number }>;
  }
): Promise<boolean> {
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try { await track.applyConstraints({ advanced: [control as MediaTrackConstraintSet] }); return true; } catch { return false; }
}

export function createAdaptiveFrameScheduler(video: VideoWithRvfc | null | undefined, options: AdaptiveFrameSchedulerOptions): AdaptiveFrameScheduler {
  const minInterval = Math.max(33, options.minIntervalMs ?? 50);
  const maxInterval = Math.max(minInterval, options.maxIntervalMs ?? 160);
  let intervalMs = Math.min(maxInterval, Math.max(minInterval, options.initialIntervalMs ?? 66));
  let running = false; let processing = false; let droppedFrames = 0; let lastRunAt = 0;
  let timerId: ReturnType<typeof setTimeout> | null = null; let rvfcId: number | null = null;

  const scheduleNext = (): void => {
    if (!running) return;
    if (video && typeof video.requestVideoFrameCallback === 'function') {
      rvfcId = video.requestVideoFrameCallback(() => {
        rvfcId = null;
        if (!running) return;
        options.onVideoFrame?.();
        if (Date.now() - lastRunAt >= intervalMs) void triggerTick();
        scheduleNext();
      });
      return;
    }
    timerId = setTimeout(() => { timerId = null; if (running) void triggerTick().finally(() => scheduleNext()); }, intervalMs);
  };

  const triggerTick = async (): Promise<boolean> => {
    if (processing) { droppedFrames++; options.onDroppedFrame?.(droppedFrames); return false; }
    processing = true; lastRunAt = Date.now();
    try { await options.onFrame(); } finally {
      intervalMs = Math.min(maxInterval, Math.max(minInterval, Math.round((Date.now() - lastRunAt) * 1.8)));
      processing = false;
    }
    return true;
  };

  return {
    start() { if (!running) { running = true; scheduleNext(); } },
    stop() {
      running = false;
      if (timerId !== null) { clearTimeout(timerId); timerId = null; }
      if (rvfcId !== null && video?.cancelVideoFrameCallback) { video.cancelVideoFrameCallback(rvfcId); rvfcId = null; }
    },
    isRunning: () => running, isProcessing: () => processing,
    getIntervalMs: () => intervalMs, getDroppedFrames: () => droppedFrames, triggerTick,
  };
}

export function attachStreamInterruptionRecovery(stream: MediaStream | null | undefined, onInterrupted: (reason: 'ended' | 'muted') => void): () => void {
  if (!stream || typeof stream.getVideoTracks !== 'function') return () => undefined;
  let triggered = false;
  const tracks = stream.getVideoTracks();
  const fire = (r: 'ended' | 'muted') => () => { if (!triggered) { triggered = true; onInterrupted(r); } };
  const onEnd = fire('ended'); const onMute = fire('muted');
  tracks.forEach(t => { t.addEventListener('ended', onEnd); t.addEventListener('mute', onMute); });
  return () => tracks.forEach(t => { t.removeEventListener('ended', onEnd); t.removeEventListener('mute', onMute); });
}
