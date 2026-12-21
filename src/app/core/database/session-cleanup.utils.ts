import { clearAllLocalCollections } from './local-fallback-store.utils';

export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  removeItem(key: string): void;
}

const SENSITIVE_KEY_PREFIXES = [
  'st_local_col_v1_',
  'ppstok_',
  'aisrp_',
  'pi_',
  'ocr_',
  'camera_',
  'export_',
  'inventory_cache_',
  'siparis_ai_'
] as const;

function purgeMatchingKeys(storage: StorageLike | null | undefined): number {
  if (!storage) return 0;
  const toDelete: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key) continue;
    const lower = key.toLowerCase();
    if (SENSITIVE_KEY_PREFIXES.some(prefix => lower.startsWith(prefix))) {
      toDelete.push(key);
    }
  }
  for (const key of toDelete) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage access errors during sign-out cleanup
    }
  }
  return toDelete.length;
}

export function purgeSensitiveBrowserState(
  localStore?: StorageLike | null,
  sessionStore?: StorageLike | null
): { purgedLocalKeys: number; purgedSessionKeys: number } {
  const resolvedLocal =
    localStore !== undefined
      ? localStore
      : typeof window !== 'undefined' ? window.localStorage : null;
  const resolvedSession =
    sessionStore !== undefined
      ? sessionStore
      : typeof window !== 'undefined' ? window.sessionStorage : null;

  clearAllLocalCollections();
  const purgedLocalKeys = purgeMatchingKeys(resolvedLocal);
  const purgedSessionKeys = purgeMatchingKeys(resolvedSession);
  return { purgedLocalKeys, purgedSessionKeys };
}
