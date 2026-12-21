import { Injectable, signal } from '@angular/core';
import { doc, updateDoc, writeBatch, type QueryDocumentSnapshot } from 'firebase/firestore';
import type { IntegrationOutboxEvent, OutboxProcessingStatus } from '../../models';
import { firestore } from '../database/firebase.config';
import {
  type AtomicWriteOperation,
  FirestoreOperationType,
  getCurrentAuthUid,
  handleFirestoreError,
  saveDocument
} from '../database/firestore-helpers';
import { readLocalCollection, upsertLocalDocuments } from '../database/local-fallback-store.utils';
import { fetchOwnerCollectionPage } from '../database/firestore-pagination.utils';
import {
  type BuildOutboxEventInput,
  buildOutboxEvent,
  createOutboxWriteOp,
  validateOutboxEvent
} from './outbox-event.builder';

export interface OutboxTransitionPatch {
  processingStatus: OutboxProcessingStatus;
  attemptCount: number;
  publishedAt: string | null;
  lastError: string | null;
}

@Injectable({ providedIn: 'root' })
export class OutboxDbService {
  readonly lastEmittedEventId = signal<string | null>(null);
  readonly lastEmitError = signal<string | null>(null);
  readonly hasMoreEvents = signal<boolean>(false);
  private lastCursor: QueryDocumentSnapshot | null = null;

  buildAtomicOp(input: BuildOutboxEventInput): AtomicWriteOperation {
    const op = createOutboxWriteOp(input);
    this.lastEmittedEventId.set(op.id);
    return op;
  }

  async emitStandalone(input: BuildOutboxEventInput): Promise<IntegrationOutboxEvent | null> {
    const event = buildOutboxEvent(input);
    const validation = validateOutboxEvent(event);
    if (!validation.valid) {
      this.lastEmitError.set(validation.errors.join(', '));
      return null;
    }
    try {
      this.lastEmitError.set(null);
      await saveDocument('integrationOutbox', event);
      this.lastEmittedEventId.set(event.id);
      return event;
    } catch (err) {
      this.lastEmitError.set(err instanceof Error ? err.message : String(err));
      return null;
    }
  }

  async fetchRecentEvents(maxDocs = 50, loadMore = false): Promise<IntegrationOutboxEvent[]> {
    if (!getCurrentAuthUid()) {
      this.hasMoreEvents.set(false);
      return readLocalCollection<IntegrationOutboxEvent>('integrationOutbox')
        .sort((a, b) => (b.occurredAt || '').localeCompare(a.occurredAt || ''))
        .slice(0, maxDocs);
    }
    try {
      const cursor = loadMore ? this.lastCursor : null;
      const page = await fetchOwnerCollectionPage<IntegrationOutboxEvent>(
        'integrationOutbox',
        { orderByField: 'occurredAt', direction: 'desc', pageSize: Math.min(maxDocs, 100) },
        cursor
      );
      this.lastCursor = page.lastDoc;
      this.hasMoreEvents.set(page.hasMore);
      return page.items;
    } catch (err) {
      this.lastEmitError.set(err instanceof Error ? err.message : String(err));
      return [];
    }
  }

  async updateEventTransition(
    event: IntegrationOutboxEvent,
    patch: OutboxTransitionPatch
  ): Promise<boolean> {
    if (event.processingStatus === 'PUBLISHED') return false;
    if (!getCurrentAuthUid()) {
      upsertLocalDocuments('integrationOutbox', [{ ...event, ...patch }]);
      return true;
    }
    try {
      await updateDoc(doc(firestore, 'integrationOutbox', event.id), {
        processingStatus: patch.processingStatus,
        attemptCount: patch.attemptCount,
        publishedAt: patch.publishedAt,
        lastError: patch.lastError
      });
      return true;
    } catch (err) {
      handleFirestoreError(err, FirestoreOperationType.UPDATE, `integrationOutbox/${event.id}`);
    }
  }

  async batchUpdateEventTransitions(
    updates: { event: IntegrationOutboxEvent; patch: OutboxTransitionPatch }[]
  ): Promise<number> {
    const valid = updates.filter(u => u.event.processingStatus !== 'PUBLISHED');
    if (valid.length === 0) return 0;
    if (!getCurrentAuthUid()) {
      upsertLocalDocuments('integrationOutbox', valid.map(u => ({ ...u.event, ...u.patch })));
      return valid.length;
    }
    try {
      for (let i = 0; i < valid.length; i += 400) {
        const batch = writeBatch(firestore);
        for (const { event, patch } of valid.slice(i, i + 400)) {
          batch.update(doc(firestore, 'integrationOutbox', event.id), {
            processingStatus: patch.processingStatus,
            attemptCount: patch.attemptCount,
            publishedAt: patch.publishedAt,
            lastError: patch.lastError
          });
        }
        await batch.commit();
      }
      return valid.length;
    } catch (err) {
      handleFirestoreError(err, FirestoreOperationType.UPDATE, `integrationOutbox(${valid.length})`);
    }
  }
}
