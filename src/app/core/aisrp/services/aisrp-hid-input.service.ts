import { Injectable } from '@angular/core';
import { HidScannerBuffer, type HidScanPayload } from '../capture/hid-scanner.utils';

@Injectable({ providedIn: 'root' })
export class AisrpHidInputService {
  private readonly buffer = new HidScannerBuffer();
  private listener: ((event: KeyboardEvent) => void) | null = null;

  attach(onPayload: (payload: HidScanPayload) => void): void {
    this.detach();
    if (typeof window === 'undefined') return;
    this.buffer.reset();
    this.listener = event => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) && !target.dataset?.['aisrpHid']) return;
      const payload = this.buffer.feed({
        key: event.key, timestamp: event.timeStamp || Date.now(),
        ctrlKey: event.ctrlKey, altKey: event.altKey, metaKey: event.metaKey
      });
      if (payload) { event.preventDefault(); onPayload(payload); }
    };
    window.addEventListener('keydown', this.listener, true);
  }

  detach(): void {
    if (this.listener && typeof window !== 'undefined') window.removeEventListener('keydown', this.listener, true);
    this.listener = null;
    this.buffer.reset();
  }
}