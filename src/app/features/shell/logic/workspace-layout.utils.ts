import { clampWindowBounds, computeSnapBounds, computeSplitPaneBounds } from './workspace-geometry.utils';
import type { SnapRegion, SplitDirection, ViewportSize, WorkspaceShellState } from './workspace-interaction.types';

export function beginSnapPreview(state: WorkspaceShellState, windowId: string, region: SnapRegion): WorkspaceShellState {
  return {
    ...state,
    windows: state.windows.map(w => (w.id === windowId ? { ...w, state: 'snapping', snapPreview: region } : w))
  };
}

export function cancelWindowInteraction(state: WorkspaceShellState, windowId: string): WorkspaceShellState {
  return {
    ...state,
    windows: state.windows.map(w => (w.id === windowId && w.state === 'snapping' ? { ...w, state: 'focused', snapPreview: null } : w))
  };
}

export function commitSnap(state: WorkspaceShellState, windowId: string, viewport: ViewportSize): WorkspaceShellState {
  return {
    ...state,
    windows: state.windows.map(w => {
      if (w.id !== windowId || !w.snapPreview) return w;
      return {
        ...w,
        state: w.snapPreview === 'maximize' ? 'maximized' : 'focused',
        restoreBounds: w.bounds,
        bounds: computeSnapBounds(w.snapPreview, viewport),
        snapPreview: null
      };
    })
  };
}

export function applySplitLayout(
  state: WorkspaceShellState,
  direction: SplitDirection,
  primaryWindowId: string,
  secondaryWindowId: string,
  ratio: number,
  viewport: ViewportSize
): WorkspaceShellState {
  const calc = computeSplitPaneBounds(direction, ratio, viewport);
  return {
    ...state,
    windows: state.windows.map(w => {
      if (w.id === primaryWindowId) return { ...w, bounds: calc.primary, state: 'focused' };
      if (w.id === secondaryWindowId) return { ...w, bounds: calc.secondary, state: 'normal' };
      return w;
    }),
    workspaces: state.workspaces.map(ws =>
      ws.id === state.activeWorkspaceId
        ? {
            ...ws,
            splitLayout: {
              direction,
              ratio: calc.ratio,
              minPanePx: 360,
              primaryWindowId,
              secondaryWindowId,
              collapsedReason: calc.collapsedReason
            }
          }
        : ws
    )
  };
}

export function createWorkspaceDesktop(
  state: WorkspaceShellState,
  name: string
): { state: WorkspaceShellState; workspaceId: string } {
  const workspaceId = `ws-${state.workspaces.length + 1}`;
  const workspaces = [
    ...state.workspaces.map(ws => ({ ...ws, state: 'inactive' as const })),
    {
      id: workspaceId,
      name: name.trim() || `Masaüstü ${state.workspaces.length + 1}`,
      state: 'active' as const,
      focusHistory: [],
      splitLayout: null
    }
  ];
  return { state: { ...state, workspaces, activeWorkspaceId: workspaceId, focusedWindowId: null }, workspaceId };
}

export function switchWorkspaceDesktop(state: WorkspaceShellState, workspaceId: string): WorkspaceShellState {
  const target = state.workspaces.find(ws => ws.id === workspaceId);
  if (!target) return state;
  const lastFocused = target.focusHistory[target.focusHistory.length - 1] ?? null;
  return {
    ...state,
    activeWorkspaceId: workspaceId,
    focusedWindowId: lastFocused,
    workspaces: state.workspaces.map(ws => ({ ...ws, state: ws.id === workspaceId ? 'active' : 'inactive' }))
  };
}

export function reclampAllWindowsForViewport(state: WorkspaceShellState, viewport: ViewportSize): WorkspaceShellState {
  let next: WorkspaceShellState = {
    ...state,
    windows: state.windows.map(w => ({
      ...w,
      bounds: clampWindowBounds(w.bounds, w.minWidth, w.minHeight, viewport),
      restoreBounds: w.restoreBounds ? clampWindowBounds(w.restoreBounds, w.minWidth, w.minHeight, viewport) : null
    }))
  };
  const activeWs = next.workspaces.find(ws => ws.id === next.activeWorkspaceId);
  if (activeWs?.splitLayout) {
    const sl = activeWs.splitLayout;
    next = applySplitLayout(next, sl.direction, sl.primaryWindowId, sl.secondaryWindowId, sl.ratio, viewport);
  }
  return next;
}
