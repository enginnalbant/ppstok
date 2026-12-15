import { BehaviorSubject } from 'rxjs';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  writeBatch
} from 'firebase/firestore';
import { firestore } from './firebase.config';

export const ALL_COLLECTIONS = [
  'cariler', 'siparisler', 'stoklar', 'plannedOrders', 'talepler', 'cariHareketleri',
  'fasonIsler', 'mutabakatlar', 'stokHareketleri', 'notebooks', 'notes', 'todos',
  'events', 'reminders', 'bookmarks', 'jobShipments', 'sablonlar', 'stokSayimRaporlar', 'cariFasonFiyatlar'
] as const;

export const INVENTORY_ENGINE_COLLECTIONS = [
  'partCategories', 'warehouses', 'stockLocations', 'stockItems', 'supplierParts',
  'purchaseQuotations', 'inventoryLedger', 'inventoryEvents', 'inventorySettings', 'stockReceipts', 'inventoryCounters'
] as const;

export type CollectionName = (typeof ALL_COLLECTIONS)[number];
export type InventoryCollectionName = (typeof INVENTORY_ENGINE_COLLECTIONS)[number];
export type OutboxCollectionName = 'integrationOutbox';
export type AnyCollectionName = CollectionName | InventoryCollectionName | OutboxCollectionName;

export enum FirestoreOperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: FirestoreOperationType;
  path: string | null;
}

export function handleFirestoreError(
  error: unknown,
  operationType: FirestoreOperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(firestore, 'inventorySettings', 'default'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore offline — check Firebase configuration.');
    }
    return false;
  }
}

export function cleanUndefined<T>(obj: T): T {
  if (obj === null || obj === undefined) return null as unknown as T;
  if (Array.isArray(obj)) return obj.map(item => cleanUndefined(item)) as unknown as T;
  if (typeof obj === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const key of Object.keys(obj as Record<string, unknown>)) {
      const val = (obj as Record<string, unknown>)[key];
      if (val !== undefined) {
        cleaned[key] = cleanUndefined(val);
      }
    }
    return cleaned as T;
  }
  return obj;
}

export function subscribeFirestoreCollection<T>(
  colName: AnyCollectionName,
  subject: BehaviorSubject<T[]>,
  maxDocs?: number,
  onStatus?: (error: Error | null) => void
): () => void {
  const colRef = collection(firestore, colName);
  const q = maxDocs !== undefined && maxDocs > 0 ? query(colRef, limit(maxDocs)) : query(colRef);
  return onSnapshot(
    q,
    snapshot => {
      onStatus?.(null);
      subject.next(snapshot.docs.map(d => d.data() as T));
    },
    error => {
      console.error(`Firestore Error (${colName}):`, error);
      onStatus?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function saveDocument<T extends { id: string }>(
  colName: AnyCollectionName,
  item: T
): Promise<void> {
  try {
    await setDoc(doc(firestore, colName, item.id), cleanUndefined(item));
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.WRITE, `${colName}/${item.id}`);
  }
}

export async function deleteDocument(colName: AnyCollectionName, id: string): Promise<void> {
  try {
    await deleteDoc(doc(firestore, colName, id));
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.DELETE, `${colName}/${id}`);
  }
}

export interface AtomicWriteOperation {
  colName: AnyCollectionName;
  id: string;
  data: Record<string, unknown>;
  mode?: 'set' | 'delete';
}

export async function commitAtomicOperations(ops: AtomicWriteOperation[]): Promise<void> {
  if (ops.length === 0) return;
  try {
    const batch = writeBatch(firestore);
    for (const op of ops) {
      const ref = doc(firestore, op.colName, op.id);
      if (op.mode === 'delete') {
        batch.delete(ref);
      } else {
        batch.set(ref, cleanUndefined(op.data));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.WRITE, `atomicBatch(${ops.length})`);
  }
}

export async function batchWriteChunks<T extends { id: string }>(
  colName: AnyCollectionName,
  items: T[],
  chunkSize = 400
): Promise<void> {
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const batch = writeBatch(firestore);
    for (const item of chunk) {
      batch.set(doc(firestore, colName, item.id), cleanUndefined(item));
    }
    await batch.commit();
  }
}

export async function batchDeleteChunks(colName: AnyCollectionName, ids: string[], chunkSize = 400): Promise<void> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  try {
    for (let i = 0; i < uniqueIds.length; i += chunkSize) {
      const batch = writeBatch(firestore);
      for (const id of uniqueIds.slice(i, i + chunkSize)) batch.delete(doc(firestore, colName, id));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, FirestoreOperationType.DELETE, `${colName}(${uniqueIds.length})`);
  }
}

export async function clearFirestoreCollection(colName: string, chunkSize = 400): Promise<void> {
  try {
    const qSnap = await getDocs(collection(firestore, colName));
    const docs = qSnap.docs;
    for (let i = 0; i < docs.length; i += chunkSize) {
      const batch = writeBatch(firestore);
      for (const d of docs.slice(i, i + chunkSize)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  } catch (err) {
    console.error(`Error clearing collection ${colName}:`, err);
  }
}
