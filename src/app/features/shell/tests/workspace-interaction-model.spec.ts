import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WORKSPACE_APP_CATALOG } from '../logic/workspace-app-catalog.utils';
import {
  applySplitLayout,
  beginSnapPreview,
  cancelWindowInteraction,
  commitSnap,
  createInitialWorkspaceState,
  createWorkspaceDesktop,
  focusWindow,
  minimizeWindow,
  moveOrResizeWindow,
  openOrFocusAppWindow,
  reclampAllWindowsForViewport,
  requestCloseWindow,
  restoreWindow,
  setWindowDirtyOrBusy,
  switchWorkspaceDesktop,
  toggleMaximizeWindow
} from '../logic/workspace-state-machine.utils';
import { isDragHandleAllowed } from '../logic/workspace-geometry.utils';
import { buildContextMenuActions, computeDockItems } from '../logic/workspace-context-menu.utils';

const DESKTOP_1440 = { width: 1440, height: 900 };
const INVENTORY_APP = WORKSPACE_APP_CATALOG.find(a => a.id === 'ppstok.inventory')!;
const RECEIVING_APP = WORKSPACE_APP_CATALOG.find(a => a.id === 'ppstok.receiving')!;
const AI_APP = WORKSPACE_APP_CATALOG.find(a => a.id === 'ppstok.ai-assistant')!;

describe('01-product: Workspace Interaction Model & Deterministic State Machine', () => {
  it('opens, focuses existing singleton instances, allows multi-instance apps, and maintains z-order', () => {
    let state = createInitialWorkspaceState(DESKTOP_1440);
    const open1 = openOrFocusAppWindow(state, RECEIVING_APP, DESKTOP_1440);
    state = open1.state;
    const open2 = openOrFocusAppWindow(state, INVENTORY_APP, DESKTOP_1440);
    state = open2.state;

    assert.equal(state.windows.length, 2);
    assert.equal(state.focusedWindowId, open2.windowId);

    // Re-launching singleton receiving focuses existing instance instead of duplicating
    const refocus = openOrFocusAppWindow(state, RECEIVING_APP, DESKTOP_1440);
    state = refocus.state;
    assert.equal(state.windows.length, 2);
    assert.equal(refocus.reusedExisting, true);
    assert.equal(refocus.windowId, open1.windowId);
    assert.equal(state.focusedWindowId, open1.windowId);

    const w1 = state.windows.find(w => w.id === open1.windowId)!;
    const w2 = state.windows.find(w => w.id === open2.windowId)!;
    assert.ok(w1.zIndex > w2.zIndex && w1.zIndex >= 100 && w1.zIndex < 600);

    // Re-launching multi-instance inventory creates a second isolated window
    const open3 = openOrFocusAppWindow(state, INVENTORY_APP, DESKTOP_1440);
    assert.equal(open3.reusedExisting, false);
    assert.equal(open3.state.windows.length, 3);
  });

  it('handles maximize/restore, minimize/restore, snap preview/commit, and pointer cancellation', () => {
    let state = createInitialWorkspaceState(DESKTOP_1440);
    const { state: s1, windowId } = openOrFocusAppWindow(state, INVENTORY_APP, DESKTOP_1440);
    state = s1;
    const initialBounds = state.windows[0].bounds;

    state = toggleMaximizeWindow(state, windowId, DESKTOP_1440);
    assert.equal(state.windows[0].state, 'maximized');
    assert.equal(state.windows[0].bounds.width, DESKTOP_1440.width);

    state = toggleMaximizeWindow(state, windowId, DESKTOP_1440);
    assert.equal(state.windows[0].state, 'focused');
    assert.deepEqual(state.windows[0].bounds, initialBounds);

    state = beginSnapPreview(state, windowId, 'left');
    assert.equal(state.windows[0].state, 'snapping');
    state = cancelWindowInteraction(state, windowId);
    assert.equal(state.windows[0].state, 'focused');
    assert.equal(state.windows[0].snapPreview, null);

    state = beginSnapPreview(state, windowId, 'right');
    state = commitSnap(state, windowId, DESKTOP_1440);
    assert.equal(state.windows[0].state, 'focused');
    assert.equal(state.windows[0].bounds.x, DESKTOP_1440.width / 2);

    state = minimizeWindow(state, windowId);
    assert.equal(state.windows[0].state, 'minimized');
    state = restoreWindow(state, windowId, DESKTOP_1440);
    assert.equal(state.windows[0].state, 'focused');
  });

  it('creates explicit split layouts and collapses gracefully when viewport is too narrow', () => {
    let state = createInitialWorkspaceState(DESKTOP_1440);
    const r1 = openOrFocusAppWindow(state, INVENTORY_APP, DESKTOP_1440);
    const r2 = openOrFocusAppWindow(r1.state, AI_APP, DESKTOP_1440);
    state = applySplitLayout(r2.state, 'vertical', r1.windowId, r2.windowId, 0.55, DESKTOP_1440);

    const activeWs = state.workspaces.find(w => w.id === state.activeWorkspaceId)!;
    assert.ok(activeWs.splitLayout !== null);
    assert.equal(activeWs.splitLayout?.collapsedReason, undefined);

    const narrow = applySplitLayout(state, 'vertical', r1.windowId, r2.windowId, 0.5, { width: 390, height: 844 });
    const narrowWs = narrow.workspaces.find(w => w.id === narrow.activeWorkspaceId)!;
    assert.ok(narrowWs.splitLayout?.collapsedReason);
  });

  it('protects unsaved dirty forms and busy operations from silent close', () => {
    let state = createInitialWorkspaceState(DESKTOP_1440);
    const { state: s1, windowId } = openOrFocusAppWindow(state, RECEIVING_APP, DESKTOP_1440);
    state = setWindowDirtyOrBusy(s1, windowId, { dirtyForm: true, busyReason: 'Mal kabul fişi kaydediliyor' });

    const blocked = requestCloseWindow(state, windowId, false);
    assert.equal(blocked.closed, false);
    assert.ok(blocked.blockedReason && blocked.blockedReason.includes('Mal kabul'));
    assert.ok(blocked.recommendedNextStep);

    const forced = requestCloseWindow(blocked.state, windowId, true);
    assert.equal(forced.closed, true);
    assert.equal(forced.state.windows.length, 0);
  });

  it('preserves open windows across desktop switches and clamps bounds across all 6 viewports', () => {
    let state = createInitialWorkspaceState(DESKTOP_1440);
    const r1 = openOrFocusAppWindow(state, INVENTORY_APP, DESKTOP_1440);
    state = createWorkspaceDesktop(r1.state, 'Satınalma Masaüstü').state;
    const secondWsId = state.activeWorkspaceId;
    const r2 = openOrFocusAppWindow(state, AI_APP, DESKTOP_1440);
    state = switchWorkspaceDesktop(r2.state, state.workspaces[0].id);

    assert.equal(state.activeWorkspaceId, state.workspaces[0].id);
    assert.equal(state.windows.filter(w => w.workspaceId === secondWsId).length, 1);

    state = moveOrResizeWindow(state, r1.windowId, { x: 2000, y: 1500, width: 1200, height: 800 }, DESKTOP_1440);
    const viewports = [
      { width: 1280, height: 720 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
      { width: 1024, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 }
    ];
    for (const vp of viewports) {
      state = reclampAllWindowsForViewport(state, vp);
      for (const win of state.windows) {
        assert.ok(win.bounds.x >= 0 && win.bounds.x < vp.width);
        assert.ok(win.bounds.y >= 0 && win.bounds.y < vp.height);
        assert.ok(win.bounds.width <= vp.width);
      }
    }
  });

  it('restricts window dragging to titlebar/drag handles and builds target-specific context menus & dock indicators', () => {
    assert.equal(isDragHandleAllowed('window-titlebar'), true);
    assert.equal(isDragHandleAllowed('window-drag-handle'), true);
    assert.equal(isDragHandleAllowed('table-cell'), false);
    assert.equal(isDragHandleAllowed('text-selection'), false);

    let state = createInitialWorkspaceState(DESKTOP_1440);
    const r1 = openOrFocusAppWindow(state, INVENTORY_APP, DESKTOP_1440);
    state = focusWindow(r1.state, r1.windowId);

    const dock = computeDockItems(state, WORKSPACE_APP_CATALOG);
    const invDock = dock.find(d => d.appId === 'ppstok.inventory')!;
    assert.equal(invDock.isOpen, true);
    assert.equal(invDock.isFocused, true);
    assert.equal(invDock.isMinimized, false);

    for (const target of ['empty-workspace', 'dock-item', 'window-titlebar', 'app-content'] as const) {
      const actions = buildContextMenuActions(target, { canWriteStock: false, hasFocusedWindow: true });
      assert.ok(actions.length > 0);
    }
  });
});
