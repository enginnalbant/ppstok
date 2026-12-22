import { Injectable, signal } from '@angular/core';

export type GlassToastTone = 'info' | 'success' | 'warning' | 'error';

export interface GlassToastItem {
  readonly id: string;
  readonly tone: GlassToastTone;
  readonly title: string;
  readonly message?: string;
}

let toastSeq = 0;

@Injectable({ providedIn: 'root' })
export class GlassToastService {
  private readonly items = signal<readonly GlassToastItem[]>([]);
  readonly toasts = this.items.asReadonly();

  show(tone: GlassToastTone, title: string, message?: string, durationMs = 3800): string {
    const id = `toast-${++toastSeq}`;
    this.items.update(list => [...list.slice(-3), { id, tone, title, message }]);
    if (durationMs > 0 && typeof setTimeout === 'function') {
      setTimeout(() => this.dismiss(id), durationMs);
    }
    return id;
  }

  dismiss(id: string): void {
    this.items.update(list => list.filter(t => t.id !== id));
  }

  clear(): void {
    this.items.set([]);
  }
}
