import type { ViewportSize } from './workspace-interaction.types';
import type { ZLayerId } from './z-layer-composition.utils';

export type FocusScope = 'page' | 'workspace' | 'focused-window' | 'local-overlay' | 'global-overlay' | 'modal';
export type OverlayFocusPolicy = 'modal-trap' | 'roving-menu' | 'none';
export type OverlayDismissPolicy = 'escape-and-outside' | 'escape-only' | 'explicit-only';

export interface ActiveOverlayRecord {
  readonly id: string;
  readonly ownerId: string;
  readonly layer: Extract<ZLayerId, 'Z3' | 'Z5' | 'Z6' | 'Z7'>;
  readonly focusPolicy: OverlayFocusPolicy;
  readonly dismissPolicy: OverlayDismissPolicy;
  readonly restoreFocusTargetId: string | null;
}

export function pushOverlay(
  stack: readonly ActiveOverlayRecord[],
  record: ActiveOverlayRecord
): readonly ActiveOverlayRecord[] {
  return [...stack.filter(item => item.id !== record.id), record];
}

export function dismissOverlayByTrigger(
  stack: readonly ActiveOverlayRecord[],
  trigger: 'escape' | 'outside-click' | 'explicit',
  targetId?: string
): { stack: readonly ActiveOverlayRecord[]; dismissed: ActiveOverlayRecord | null } {
  if (stack.length === 0) return { stack, dismissed: null };
  const top = targetId ? stack.find(i => i.id === targetId) : stack[stack.length - 1];
  if (!top) return { stack, dismissed: null };
  if (trigger === 'outside-click' && top.dismissPolicy !== 'escape-and-outside') {
    return { stack, dismissed: null };
  }
  if (trigger === 'escape' && top.dismissPolicy === 'explicit-only') {
    return { stack, dismissed: null };
  }
  return { stack: stack.filter(i => i.id !== top.id), dismissed: top };
}

export function resolveActiveFocusScope(
  stack: readonly ActiveOverlayRecord[],
  hasFocusedWindow: boolean
): FocusScope {
  const top = stack[stack.length - 1];
  if (top) {
    if (top.layer === 'Z6' || top.layer === 'Z7') return 'modal';
    if (top.layer === 'Z5') return 'global-overlay';
    return 'local-overlay';
  }
  return hasFocusedWindow ? 'focused-window' : 'workspace';
}

export interface ShortcutBinding {
  readonly id: string;
  readonly combo: string;
  readonly scope: FocusScope;
  readonly priority: number;
  readonly label: string;
}

export interface ShortcutEventContext {
  readonly combo: string;
  readonly activeScope: FocusScope;
  readonly isInputFocused: boolean;
  readonly isComposing: boolean;
}

export function shouldSuppressGlobalShortcut(ctx: ShortcutEventContext): boolean {
  if (ctx.isComposing) return true;
  if (ctx.isInputFocused && !ctx.combo.startsWith('Escape') && !ctx.combo.startsWith('Alt+')) return true;
  return false;
}

export function resolveShortcutBinding(
  bindings: readonly ShortcutBinding[],
  ctx: ShortcutEventContext
): ShortcutBinding | null {
  if (shouldSuppressGlobalShortcut(ctx)) return null;
  const normalized = ctx.combo.trim().toLowerCase();
  const candidates = bindings
    .filter(b => b.combo.trim().toLowerCase() === normalized)
    .sort((a, b) => b.priority - a.priority);
  return candidates.find(b => b.scope === ctx.activeScope) ?? candidates.find(b => b.scope === 'workspace') ?? null;
}

export function listShortcutConflicts(bindings: readonly ShortcutBinding[]): readonly string[] {
  const seen = new Map<string, number>();
  const conflicts: string[] = [];
  for (const b of bindings) {
    const key = `${b.scope}::${b.combo.trim().toLowerCase()}`;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (count === 2) conflicts.push(key);
  }
  return conflicts;
}

export function computeClampedMenuPosition(
  anchorX: number,
  anchorY: number,
  menuWidth: number,
  menuHeight: number,
  viewport: ViewportSize,
  margin = 8
): { x: number; y: number } {
  const x = anchorX + menuWidth + margin > viewport.width ? Math.max(margin, viewport.width - menuWidth - margin) : Math.max(margin, anchorX);
  const y = anchorY + menuHeight + margin > viewport.height ? Math.max(margin, viewport.height - menuHeight - margin) : Math.max(margin, anchorY);
  return { x: Math.round(x), y: Math.round(y) };
}
