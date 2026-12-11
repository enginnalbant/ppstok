import { Injectable, computed, inject, signal } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import type { InventoryDomainEvent, InventoryEventType } from '../../../models';

@Injectable({ providedIn: 'root' })
export class InventoryEventBusService {
  private readonly store = inject(AppStoreService);
  private readonly sessionEvents = signal<InventoryDomainEvent[]>([]);
  private readonly listeners = new Map<InventoryEventType | '*', Set<(e: InventoryDomainEvent) => void>>();

  readonly events = computed<InventoryDomainEvent[]>(() => {
    const persisted = this.store.invDb.inventoryEvents();
    const local = this.sessionEvents();
    const map = new Map<string, InventoryDomainEvent>();
    for (const e of persisted) map.set(e.id, e);
    for (const e of local) map.set(e.id, e);
    return Array.from(map.values())
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 120);
  });

  readonly lastEvent = computed<InventoryDomainEvent | null>(() => this.events()[0] ?? null);

  readonly criticalEventCount = computed<number>(
    () => this.events().filter(e => e.severity === 'critical' || e.severity === 'warning').length
  );

  subscribe(type: InventoryEventType | '*', handler: (e: InventoryDomainEvent) => void): () => void {
    const set = this.listeners.get(type) || new Set();
    set.add(handler);
    this.listeners.set(type, set);
    return () => set.delete(handler);
  }

  emit(event: InventoryDomainEvent, persist = true): void {
    this.sessionEvents.update(list => [event, ...list].slice(0, 80));
    this.listeners.get(event.type)?.forEach(fn => fn(event));
    this.listeners.get('*')?.forEach(fn => fn(event));
    if (persist) {
      void this.store.invDb.appendEvent(event).catch(err =>
        console.error('Event persistence error:', err)
      );
    }
  }

  emitMany(events: InventoryDomainEvent[], persist = false): void {
    for (const evt of events) this.emit(evt, persist);
  }
}
