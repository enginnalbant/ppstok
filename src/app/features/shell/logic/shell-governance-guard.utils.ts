import {
  selectReferencesForTask,
  type DesignReferenceRoute,
  type DesignTaskKind
} from './shell-reference-routing.utils';

export { selectReferencesForTask };
export type { DesignReferenceRoute, DesignTaskKind };

export type VisualCapabilityMode = 'reduced-a11y' | 'css-only' | 'gpu-enhanced';

export interface VisualCapabilityInput {
  readonly webglSupported: boolean;
  readonly gpuEffectsEnabled: boolean;
  readonly prefersReducedMotion: boolean;
  readonly prefersReducedTransparency: boolean;
  readonly viewportWidth?: number;
}

export function resolveVisualCapabilityMode(input: VisualCapabilityInput): VisualCapabilityMode {
  if (input.prefersReducedMotion || input.prefersReducedTransparency) {
    return 'reduced-a11y';
  }
  if (
    !input.webglSupported ||
    !input.gpuEffectsEnabled ||
    (input.viewportWidth !== undefined && input.viewportWidth < 768)
  ) {
    return 'css-only';
  }
  return 'gpu-enhanced';
}

export const WORKSPACE_PREFS_PREFIX = 'ppstok.workspace.';

export const AUTHORITATIVE_BUSINESS_COLLECTIONS: readonly string[] = [
  'stoklar',
  'stockItems',
  'inventoryLedger',
  'stockReceipts',
  'siparisler',
  'cariler',
  'cariHareketleri',
  'fasonIsler',
  'mutabakatlar',
  'talepler',
  'plannedOrders',
  'integrationOutbox'
];

const VERSIONED_PREF_KEY_RE = /^ppstok\.workspace\.[a-zA-Z0-9_-]+\.v[1-9][0-9]*$/;

export function isSafeWorkspacePrefKey(key: string): boolean {
  if (!VERSIONED_PREF_KEY_RE.test(key)) return false;
  const lower = key.toLowerCase();
  return !AUTHORITATIVE_BUSINESS_COLLECTIONS.some(col => lower.includes(`.${col.toLowerCase()}.`));
}

export function assertWorkspacePrefKey(key: string): string {
  const lower = key.toLowerCase();
  const matchedCollection = AUTHORITATIVE_BUSINESS_COLLECTIONS.find(
    col => lower === col.toLowerCase() || lower.includes(`.${col.toLowerCase()}.`)
  );
  if (matchedCollection) {
    throw new Error(`Workspace preference key '${key}' overlaps authoritative business collection '${matchedCollection}'.`);
  }
  if (!VERSIONED_PREF_KEY_RE.test(key)) {
    throw new Error(`Workspace preference key '${key}' must match '${WORKSPACE_PREFS_PREFIX}<name>.v<N>'.`);
  }
  return key;
}

export type ObservableUiState =
  | 'loading'
  | 'empty'
  | 'error'
  | 'offline'
  | 'permission-denied'
  | 'stale-data'
  | 'ready';

export const REQUIRED_OBSERVABLE_STATES: readonly Exclude<ObservableUiState, 'ready'>[] = [
  'loading',
  'empty',
  'error',
  'offline',
  'permission-denied',
  'stale-data'
];
