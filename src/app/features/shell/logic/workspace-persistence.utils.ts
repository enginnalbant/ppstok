import { assertWorkspacePrefKey } from './shell-governance-guard.utils';
import type { SplitDirection, WorkspaceShellState } from './workspace-interaction.types';

export const WORKSPACE_SCHEMA_VERSION = 3;
export const WORKSPACE_SNAPSHOT_KEY = assertWorkspacePrefKey('ppstok.workspace.snapshot.v3');

export type LayoutTreeNode =
  | { readonly kind: 'leaf'; readonly windowId: string }
  | {
      readonly kind: 'split';
      readonly direction: SplitDirection;
      readonly ratio: number;
      readonly first: LayoutTreeNode;
      readonly second: LayoutTreeNode;
    };

export interface PersistedWorkspaceSnapshot {
  readonly schemaVersion: number;
  readonly updatedAt: number;
  readonly activeWorkspaceId: string;
  readonly workspaces: readonly {
    readonly id: string;
    readonly name: string;
    readonly layoutTree: LayoutTreeNode | null;
    readonly pinnedAppIds: readonly string[];
  }[];
  readonly openWindowDescriptors: readonly {
    readonly id: string;
    readonly appId: string;
    readonly workspaceId: string;
    readonly normX: number;
    readonly normY: number;
    readonly normWidth: number;
    readonly normHeight: number;
    readonly state: string;
  }[];
}

export interface PersistenceLoadResult {
  readonly snapshot: PersistedWorkspaceSnapshot | null;
  readonly migratedFromVersion?: number;
  readonly diagnosticCorruptCopy?: string;
  readonly warning?: string;
}

const FORBIDDEN_EXPORT_KEYS = new Set([
  'token', 'idToken', 'accessToken', 'password', 'secret', 'apiKey',
  'stoklar', 'stockItems', 'inventoryLedger', 'stockReceipts', 'siparisler', 'cariler'
]);

export function normalizeLayoutTree(node: LayoutTreeNode | null): LayoutTreeNode | null {
  if (!node) return null;
  if (node.kind === 'leaf') return node;
  return {
    ...node,
    ratio: Number(Math.min(0.75, Math.max(0.25, node.ratio)).toFixed(3)),
    first: normalizeLayoutTree(node.first)!,
    second: normalizeLayoutTree(node.second)!
  };
}

export function serializeWorkspaceSnapshot(
  state: WorkspaceShellState,
  pinnedAppIds: readonly string[],
  now = Date.now()
): PersistedWorkspaceSnapshot {
  return {
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    updatedAt: now,
    activeWorkspaceId: state.activeWorkspaceId,
    workspaces: state.workspaces.map(ws => ({
      id: ws.id,
      name: ws.name,
      layoutTree: ws.splitLayout
        ? normalizeLayoutTree({
            kind: 'split',
            direction: ws.splitLayout.direction,
            ratio: ws.splitLayout.ratio,
            first: { kind: 'leaf', windowId: ws.splitLayout.primaryWindowId },
            second: { kind: 'leaf', windowId: ws.splitLayout.secondaryWindowId }
          })
        : null,
      pinnedAppIds: [...pinnedAppIds]
    })),
    openWindowDescriptors: state.windows.map(w => ({
      id: w.id,
      appId: w.appId,
      workspaceId: w.workspaceId,
      normX: w.bounds.normX,
      normY: w.bounds.normY,
      normWidth: w.bounds.normWidth,
      normHeight: w.bounds.normHeight,
      state: w.state === 'snapping' ? 'normal' : w.state
    }))
  };
}

export function migrateWorkspaceSnapshot(raw: unknown): PersistenceLoadResult {
  if (!raw || typeof raw !== 'object') {
    return { snapshot: null, diagnosticCorruptCopy: String(raw), warning: 'Geçersiz çalışma alanı kaydı; varsayılana dönüldü.' };
  }
  const obj = raw as Record<string, unknown>;
  const ver = typeof obj['schemaVersion'] === 'number' ? obj['schemaVersion'] : 0;
  if (ver < 1 || ver > WORKSPACE_SCHEMA_VERSION) {
    return {
      snapshot: null,
      diagnosticCorruptCopy: JSON.stringify(raw),
      warning: `Desteklenmeyen çalışma alanı şema sürümü (v${ver}); güvenli varsayılana dönüldü.`
    };
  }
  const workspaces = Array.isArray(obj['workspaces']) ? obj['workspaces'] : [];
  const openWindowDescriptors = Array.isArray(obj['openWindowDescriptors']) ? obj['openWindowDescriptors'] : [];
  const activeWorkspaceId = typeof obj['activeWorkspaceId'] === 'string' ? obj['activeWorkspaceId'] : 'ws-1';
  const snapshot: PersistedWorkspaceSnapshot = {
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    updatedAt: typeof obj['updatedAt'] === 'number' ? obj['updatedAt'] : Date.now(),
    activeWorkspaceId,
    workspaces: workspaces as PersistedWorkspaceSnapshot['workspaces'],
    openWindowDescriptors: openWindowDescriptors as PersistedWorkspaceSnapshot['openWindowDescriptors']
  };
  return ver < WORKSPACE_SCHEMA_VERSION ? { snapshot, migratedFromVersion: ver } : { snapshot };
}

export function sanitizeExportedLayout(payload: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (FORBIDDEN_EXPORT_KEYS.has(k)) continue;
    clean[k] = v && typeof v === 'object' && !Array.isArray(v) ? sanitizeExportedLayout(v as Record<string, unknown>) : v;
  }
  return clean;
}

export function resolveTabConflict(
  local: PersistedWorkspaceSnapshot,
  incoming: PersistedWorkspaceSnapshot
): PersistedWorkspaceSnapshot {
  return incoming.updatedAt > local.updatedAt ? incoming : local;
}
