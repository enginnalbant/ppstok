import { BehaviorSubject } from 'rxjs';
import {
  collection,
  documentId,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot
} from 'firebase/firestore';
import { firestore } from './firebase.config';
import {
  type AnyCollectionName,
  FirestoreOperationType,
  getCurrentAuthUid,
  handleFirestoreError
} from './firestore-helpers';

export interface CollectionQuerySpec {
  orderByField?: string;
  direction?: 'asc' | 'desc';
  pageSize: number;
  extraWhere?: { field: string; value: string | boolean | number }[];
}

export interface PaginatedSliceState<T> {
  items: T[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
  loadingMore: boolean;
}

export function buildOwnerScopedConstraints(
  uid: string,
  spec: CollectionQuerySpec,
  cursor?: QueryDocumentSnapshot | null
): QueryConstraint[] {
  const constraints: QueryConstraint[] = [where('ownerId', '==', uid)];
  for (const cond of spec.extraWhere ?? []) {
    constraints.push(where(cond.field, '==', cond.value));
  }
  const dir = spec.direction ?? 'desc';
  if (spec.orderByField) {
    constraints.push(orderBy(spec.orderByField, dir));
  }
  constraints.push(orderBy(documentId(), dir));
  if (cursor) {
    constraints.push(startAfter(cursor));
  }
  constraints.push(limit(spec.pageSize));
  return constraints;
}

export function subscribeOwnerCollection<T extends { id: string }>(
  colName: AnyCollectionName,
  uid: string,
  spec: CollectionQuerySpec,
  subject: BehaviorSubject<T[]>,
  onMeta?: (meta: { lastDoc: QueryDocumentSnapshot | null; hasMore: boolean }) => void,
  onStatus?: (error: Error | null) => void
): () => void {
  const constraints = buildOwnerScopedConstraints(uid, spec);
  const q = query(collection(firestore, colName), ...constraints);
  return onSnapshot(
    q,
    snapshot => {
      onStatus?.(null);
      const docs = snapshot.docs.map(d => ({ ...(d.data() as T), id: d.id }));
      subject.next(docs);
      onMeta?.({
        lastDoc: snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null,
        hasMore: snapshot.docs.length >= spec.pageSize
      });
    },
    error => {
      onStatus?.(error instanceof Error ? error : new Error(String(error)));
      try {
        handleFirestoreError(error, FirestoreOperationType.LIST, colName);
      } catch {
        // Error reported via onStatus & structured console log without unhandled async throw
      }
    }
  );
}

export async function fetchOwnerCollectionPage<T extends { id: string }>(
  colName: AnyCollectionName,
  spec: CollectionQuerySpec,
  cursor: QueryDocumentSnapshot | null = null
): Promise<{ items: T[]; lastDoc: QueryDocumentSnapshot | null; hasMore: boolean }> {
  const uid = getCurrentAuthUid();
  if (!uid) return { items: [], lastDoc: null, hasMore: false };
  try {
    const constraints = buildOwnerScopedConstraints(uid, spec, cursor);
    const snap = await getDocs(query(collection(firestore, colName), ...constraints));
    const items = snap.docs.map(d => ({ ...(d.data() as T), id: d.id }));
    return {
      items,
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : cursor,
      hasMore: snap.docs.length >= spec.pageSize
    };
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.LIST, colName);
  }
}

export function mergeUniqueById<T extends { id: string }>(existing: readonly T[], incoming: readonly T[]): T[] {
  if (incoming.length === 0) return [...existing];
  const map = new Map<string, T>();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return Array.from(map.values());
}
