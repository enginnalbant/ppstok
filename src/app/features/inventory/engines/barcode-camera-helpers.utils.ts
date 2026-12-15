import { BarcodeFormat } from '@zxing/library';

export type ScannerScanMode = 'single' | 'continuous';
export type ScannerErrorKind = 'permission_denied' | 'not_found' | 'in_use' | 'insecure_context' | 'unknown';

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

export const SUPPORTED_BARCODE_FORMATS: BarcodeFormat[] = [
  BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.CODE_93, BarcodeFormat.CODABAR,
  BarcodeFormat.QR_CODE, BarcodeFormat.ITF, BarcodeFormat.DATA_MATRIX, BarcodeFormat.PDF_417, BarcodeFormat.AZTEC
];

const REAR_CAMERA_RE = /back|rear|environment|arka/i;

export function filterValidCameraDevices(list: MediaDeviceInfo[]): CameraDeviceOption[] {
  return list
    .filter(d => Boolean(d.deviceId && d.deviceId.trim()))
    .map((d, i) => ({ deviceId: d.deviceId.trim(), label: d.label?.trim() || `Kamera ${i + 1}` }));
}

export function pickPreferredRearDevice(list: CameraDeviceOption[]): string {
  const rear = list.find(d => REAR_CAMERA_RE.test(d.label));
  return rear?.deviceId || list[0]?.deviceId || '';
}

export function isRearCameraLabel(label: string): boolean {
  return REAR_CAMERA_RE.test(label || '');
}

export function buildCameraConstraints(deviceId?: string): MediaStreamConstraints {
  const cleanId = (deviceId || '').trim();
  if (cleanId) {
    return { video: { deviceId: { exact: cleanId }, width: { ideal: 1920 }, height: { ideal: 1080 } } };
  }
  return { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } };
}

export function applyContinuousFocusIfSupported(videoEl: HTMLVideoElement): void {
  const stream = videoEl.srcObject as MediaStream | null;
  const track = stream?.getVideoTracks?.()?.[0];
  if (!track?.getCapabilities || !track.applyConstraints) return;
  try {
    const caps = track.getCapabilities() as { focusMode?: string[] };
    if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
      void track.applyConstraints({
        advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet]
      }).catch(() => undefined);
    }
  } catch {
    // Ignore unsupported capabilities on older browsers
  }
}

export function hasTorchCapability(videoEl: HTMLVideoElement, hasSwitchTorch: boolean): boolean {
  const stream = videoEl.srcObject as MediaStream | null;
  const track = stream?.getVideoTracks?.()?.[0];
  const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
  return Boolean(caps.torch && hasSwitchTorch);
}

export function classifyCameraError(err: unknown): { kind: ScannerErrorKind; message: string } {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err);
  if (name === 'NotAllowedError' || /permission|denied/i.test(msg)) {
    return { kind: 'permission_denied', message: 'Kamera izni reddedildi. Tarayıcı ayarlarından izin verin veya etiket fotoğrafı yükleyin.' };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || /not found|no video/i.test(msg)) {
    return { kind: 'not_found', message: 'Cihazda kullanılabilir kamera bulunamadı. Etiket fotoğrafı yükleyerek okuyabilirsiniz.' };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || /in use|busy/i.test(msg)) {
    return { kind: 'in_use', message: 'Kamera başka bir uygulama veya sekme tarafından kullanılıyor.' };
  }
  return { kind: 'unknown', message: `Kamera başlatılamadı: ${msg}` };
}

export interface ScreenWakeLockHandle {
  release(): Promise<void>;
}

/** Acquires Screen Wake Lock during active continuous scanning; degrades silently when unsupported. */
export async function acquireScreenWakeLock(): Promise<ScreenWakeLockHandle | null> {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<ScreenWakeLockHandle> } };
  if (!nav.wakeLock?.request) return null;
  try {
    return await nav.wakeLock.request('screen');
  } catch {
    return null;
  }
}

/** Listens for document visibilitychange and invokes onHidden when the page goes to background. */
export function attachVisibilityPause(onHidden: () => void): () => void {
  if (typeof document === 'undefined') return () => undefined;
  const handler = () => {
    if (document.visibilityState === 'hidden') onHidden();
  };
  document.addEventListener('visibilitychange', handler);
  return () => document.removeEventListener('visibilitychange', handler);
}
