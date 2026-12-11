import { Injectable, signal } from '@angular/core';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  updateDoc
} from 'firebase/firestore';
import type { IntegrationOutboxEvent, OutboxProcessingStatus } from '../../models';
import { firestore } from '../database/firebase.config';
import {
  type AtomicWriteOperation,
  FirestoreOperationType,
  handleFirestoreError,
  saveDocument
} from '../database/firestore-helpers';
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

  async fetchRecentEvents(maxDocs = 100): Promise<IntegrationOutboxEvent[]> {
    try {
      const q = query(collection(firestore, 'integrationOutbox'), limit(Math.min(maxDocs, 200)));
      const snap = await getDocs(q);
      return snap.docs
        .map(d => d.data() as IntegrationOutboxEvent)
        .sort((a, b) => String(b.occurredAt || '').localeCompare(String(a.occurredAt || '')));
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
}
