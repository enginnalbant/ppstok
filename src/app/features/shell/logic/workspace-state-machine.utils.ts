import type { AppDefinition } from './workspace-app-catalog.types';
import { clampWindowBounds, computeSnapBounds } from './workspace-geometry.utils';
import type { ViewportSize, WindowBounds, WindowCloseResult, WindowOpenResult, WorkspaceShellState, WorkspaceWindowInstance } from './workspace-interaction.types';
export { applySplitLayout, beginSnapPreview, cancelWindowInteraction, commitSnap, createWorkspaceDesktop, reclampAllWindowsForViewport, switchWorkspaceDesktop } from './workspace-layout.utils';

const BASE_WINDOW_Z = 100;
const MAX_WINDOW_Z = 590;

export function createInitialWorkspaceState(_viewport: ViewportSize): WorkspaceShellState {
  return {
    workspaces: [{ id: 'ws-1', name: 'Ana Çalışma Alanı', state: 'active', focusHistory: [], splitLayout: null }],
    activeWorkspaceId: 'ws-1',
    windows: [],
    focusedWindowId: null,
    nextZIndex: BASE_WINDOW_Z,
    nextWindowSeq: 1
  };
}

function allocateZ(state: WorkspaceShellState): { zIndex: number; nextZIndex: number } {
  const zIndex = Math.min(MAX_WINDOW_Z, state.nextZIndex);
  return { zIndex, nextZIndex: zIndex >= MAX_WINDOW_Z ? BASE_WINDOW_Z + 1 : zIndex + 1 };
}

export function focusWindow(state: WorkspaceShellState, windowId: string): WorkspaceShellState {
  const target = state.windows.find(w => w.id === windowId);
  if (!target) return state;
  const { zIndex, nextZIndex } = allocateZ(state);
  return {
    ...state,
    focusedWindowId: windowId,
    nextZIndex,
    windows: state.windows.map(w => {
      if (w.id === windowId) return { ...w, state: w.state === 'maximized' ? 'maximized' : 'focused', zIndex };
      if (w.workspaceId === target.workspaceId && w.state === 'focused') return { ...w, state: 'normal' };
      return w;
    }),
    workspaces: state.workspaces.map(ws =>
      ws.id === target.workspaceId
        ? { ...ws, focusHistory: [...ws.focusHistory.filter(h => h !== windowId), windowId] }
        : ws
    )
  };
}

export function openOrFocusAppWindow(
  state: WorkspaceShellState,
  app: AppDefinition,
  viewport: ViewportSize
): WindowOpenResult {
  if (app.instancePolicy === 'singleton-focus') {
    const existing = state.windows.find(w => w.appId === app.id && w.workspaceId === state.activeWorkspaceId);
    if (existing) return { state: focusWindow(state, existing.id), windowId: existing.id, reusedExisting: true };
  }
  const windowId = `win-${state.nextWindowSeq}`;
  const offset = ((state.nextWindowSeq - 1) % 6) * 28;
  const bounds = clampWindowBounds(
    { x: 40 + offset, y: 40 + offset, width: app.defaultSize.width, height: app.defaultSize.height },
    app.minSize.width,
    app.minSize.height,
    viewport
  );
  const created: WorkspaceWindowInstance = {
    id: windowId, appId: app.id, workspaceId: state.activeWorkspaceId, state: 'opening',
    bounds, restoreBounds: bounds, minWidth: app.minSize.width, minHeight: app.minSize.height,
    zIndex: state.nextZIndex, snapPreview: null, dirtyForm: false, busyReason: null,
    errorMessage: null, memoryPolicy: app.memoryPolicy
  };
  const nextState = focusWindow({ ...state, windows: [...state.windows, created], nextWindowSeq: state.nextWindowSeq + 1 }, windowId);
  return { state: nextState, windowId, reusedExisting: false };
}

export function moveOrResizeWindow(
  state: WorkspaceShellState,
  windowId: string,
  nextBounds: WindowBounds,
  viewport: ViewportSize
): WorkspaceShellState {
  return {
    ...state,
    windows: state.windows.map(w =>
      w.id === windowId ? { ...w, bounds: clampWindowBounds(nextBounds, w.minWidth, w.minHeight, viewport) } : w
    )
  };
}

export function toggleMaximizeWindow(state: WorkspaceShellState, windowId: string, viewport: ViewportSize): WorkspaceShellState {
  return {
    ...state,
    windows: state.windows.map(w => {
      if (w.id !== windowId) return w;
      if (w.state === 'maximized') {
        return { ...w, state: 'focused', bounds: clampWindowBounds(w.restoreBounds ?? w.bounds, w.minWidth, w.minHeight, viewport) };
      }
      return { ...w, state: 'maximized', restoreBounds: w.bounds, bounds: computeSnapBounds('maximize', viewport) };
    })
  };
}

export function minimizeWindow(state: WorkspaceShellState, windowId: string): WorkspaceShellState {
  return {
    ...state,
    focusedWindowId: state.focusedWindowId === windowId ? null : state.focusedWindowId,
    windows: state.windows.map(w => (w.id === windowId ? { ...w, state: 'minimized', snapPreview: null } : w))
  };
}

export function restoreWindow(state: WorkspaceShellState, windowId: string, viewport: ViewportSize): WorkspaceShellState {
  const restored = {
    ...state,
    windows: state.windows.map(w =>
      w.id === windowId ? { ...w, state: 'normal' as const, bounds: clampWindowBounds(w.bounds, w.minWidth, w.minHeight, viewport) } : w
    )
  };
  return focusWindow(restored, windowId);
}

export function setWindowDirtyOrBusy(
  state: WorkspaceShellState,
  windowId: string,
  patch: { dirtyForm?: boolean; busyReason?: string | null }
): WorkspaceShellState {
  return {
    ...state,
    windows: state.windows.map(w =>
      w.id === windowId
        ? { ...w, dirtyForm: patch.dirtyForm ?? w.dirtyForm, busyReason: patch.busyReason !== undefined ? patch.busyReason : w.busyReason }
        : w
    )
  };
}

export function requestCloseWindow(state: WorkspaceShellState, windowId: string, force = false): WindowCloseResult {
  const target = state.windows.find(w => w.id === windowId);
  if (!target) return { state, closed: false, blockedReason: 'Pencere bulunamadı.' };
  if (!force && (target.dirtyForm || target.busyReason)) {
    const blockedReason = target.busyReason ? `Devam eden işlem var: ${target.busyReason}` : 'Kaydedilmemiş form değişiklikleri mevcut.';
    return { state, closed: false, blockedReason, recommendedNextStep: 'Önce kaydedin veya onaylayarak kapatın.' };
  }
  const remaining = state.windows.filter(w => w.id !== windowId);
  return {
    closed: true,
    state: { ...state, windows: remaining, focusedWindowId: state.focusedWindowId === windowId ? (remaining[remaining.length - 1]?.id ?? null) : state.focusedWindowId }
  };
}
