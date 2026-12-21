export interface LocalAtomicWriteOp {
  colName: string;
  id: string;
  data: Record<string, unknown>;
  mode?: 'set' | 'delete';
}

export const LOCAL_SESSION_UID = '__local_guest__';
const KEY_PREFIX = 'st_local_col_v1_';

type Listener<T = { id: string }> = (items: T[]) => void;
const listeners = new Map<string, Set<Listener>>();

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function readLocalCollection<T extends { id: string }>(colName: string): T[] {
  if (!hasStorage()) return [];
  try {
    const raw = window.localStorage.getItem(`${KEY_PREFIX}${colName}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeLocalCollection<T extends { id: string }>(colName: string, items: T[]): void {
  if (hasStorage()) {
    try {
      window.localStorage.setItem(`${KEY_PREFIX}${colName}`, JSON.stringify(items));
    } catch {
      // Ignore quota errors in local guest mode
    }
  }
  const subs = listeners.get(colName);
  if (subs) {
    const copy = [...items];
    for (const cb of subs) cb(copy);
  }
}

export function subscribeLocalCollection<T extends { id: string }>(
  colName: string,
  cb: (items: T[]) => void
): () => void {
  let set = listeners.get(colName);
  if (!set) {
    set = new Set<Listener>();
    listeners.set(colName, set);
  }
  const wrapped = cb as Listener;
  set.add(wrapped);
  cb(readLocalCollection<T>(colName));
  return () => {
    set?.delete(wrapped);
  };
}

export function upsertLocalDocuments<T extends { id: string }>(colName: string, items: T[]): void {
  if (items.length === 0) return;
  const current = readLocalCollection<T>(colName);
  const byId = new Map<string, T>(current.map(x => [x.id, x]));
  for (const item of items) {
    if (item && item.id) byId.set(item.id, item);
  }
  writeLocalCollection(colName, Array.from(byId.values()));
}

export function deleteLocalDocuments(colName: string, ids: string[]): void {
  const drop = new Set(ids.filter(Boolean));
  if (drop.size === 0) return;
  const next = readLocalCollection<{ id: string }>(colName).filter(x => !drop.has(x.id));
  writeLocalCollection(colName, next);
}

export function clearLocalCollection(colName: string): void {
  writeLocalCollection(colName, []);
}

export function clearAllLocalCollections(): void {
  if (hasStorage()) {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(KEY_PREFIX)) keys.push(k);
    }
    for (const k of keys) {
      try {
        window.localStorage.removeItem(k);
      } catch {
        // Ignore storage errors
      }
    }
  }
  for (const subs of listeners.values()) {
    for (const cb of subs) cb([]);
  }
}

export function commitLocalAtomicOperations(ops: LocalAtomicWriteOp[]): void {
  const byCol = new Map<string, LocalAtomicWriteOp[]>();
  for (const op of ops) {
    const list = byCol.get(op.colName) ?? [];
    list.push(op);
    byCol.set(op.colName, list);
  }
  for (const [colName, colOps] of byCol.entries()) {
    const current = readLocalCollection<{ id: string }>(colName);
    const byId = new Map<string, Record<string, unknown>>(
      current.map(x => [x.id, x as unknown as Record<string, unknown>])
    );
    for (const op of colOps) {
      if (op.mode === 'delete') byId.delete(op.id);
      else byId.set(op.id, { ...op.data, id: op.id });
    }
    writeLocalCollection(
      colName,
      Array.from(byId.values()) as Array<{ id: string }>
    );
  }
}
