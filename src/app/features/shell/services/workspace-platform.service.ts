import { Injectable, computed, inject, signal } from '@angular/core';
import { AppUiService } from '../../../core/state/app-ui.service';
import { SHELL_MODE_STORAGE_KEY, resolveShellRuntimeMode, type ShellRuntimeMode } from '../logic/shell-migration-registry.utils';
import { WORKSPACE_APP_CATALOG, resolveAppPresentation } from '../logic/workspace-app-catalog.utils';
import { buildContextMenuActions, computeDockItems } from '../logic/workspace-context-menu.utils';
import type { ContextMenuAction, ContextMenuTarget, SnapRegion, ViewportSize, WorkspaceShellState } from '../logic/workspace-interaction.types';
import {
  applySplitLayout, beginSnapPreview, commitSnap, createInitialWorkspaceState, createWorkspaceDesktop,
  focusWindow, minimizeWindow, moveOrResizeWindow, openOrFocusAppWindow, reclampAllWindowsForViewport,
  requestCloseWindow, restoreWindow, switchWorkspaceDesktop, toggleMaximizeWindow
} from '../logic/workspace-state-machine.utils';
import { computeClampedMenuPosition } from '../logic/routing-overlay-focus.utils';
import { DEFAULT_THEME_STATE, type DensityToken, type SerializableThemeState, type ThemeModeToken, type TransparencyModeToken } from '../design-system/design-tokens.utils';
import { DEFAULT_APPEARANCE_PREFERENCES, applyAppearanceDraft, cancelAppearanceDraft, createAppearanceSession, resetAppearanceToDefault, updateAppearanceDraft, type AppearancePreferences, type AppearanceStudioSession } from '../logic/appearance-studio.utils';
import { resolveWallpaperById } from '../logic/z0-wallpaper-engine.utils';

export interface ActiveContextMenu {
  readonly x: number;
  readonly y: number;
  readonly target: ContextMenuTarget;
  readonly windowId?: string;
  readonly actions: readonly ContextMenuAction[];
}

@Injectable({ providedIn: 'root' })
export class WorkspacePlatformService {
  private readonly ui = inject(AppUiService);
  readonly shellMode = signal<ShellRuntimeMode>(this.detectInitialShellMode());
  readonly viewport = signal<ViewportSize>(this.readViewport());
  readonly theme = signal<SerializableThemeState>({ ...DEFAULT_THEME_STATE, mode: 'light' });
  readonly appearanceSession = signal<AppearanceStudioSession>(createAppearanceSession({ ...DEFAULT_APPEARANCE_PREFERENCES, themeMode: 'light', wallpaperId: 'porcelain-mist' }));
  readonly isCommandPaletteOpen = signal<boolean>(false);
  readonly isAppearanceStudioOpen = signal<boolean>(false);
  readonly isAppLauncherOpen = signal<boolean>(false);
  readonly shellState = signal<WorkspaceShellState>(this.buildStarterWorkspace());
  readonly contextMenu = signal<ActiveContextMenu | null>(null);
  readonly statusBanner = signal<string | null>(null);

  readonly activeWallpaperCss = computed(() => resolveWallpaperById(this.appearanceSession().draft.wallpaperId).cssBackground);
  readonly activeWorkspace = computed(() =>
    this.shellState().workspaces.find(w => w.id === this.shellState().activeWorkspaceId) ?? this.shellState().workspaces[0]
  );
  readonly visibleWindows = computed(() =>
    this.shellState().windows.filter(w => w.workspaceId === this.shellState().activeWorkspaceId && w.state !== 'minimized')
  );
  readonly focusedWindowId = computed(() => this.shellState().focusedWindowId ?? this.visibleWindows().at(-1)?.id ?? null);
  readonly dockItems = computed(() => computeDockItems(this.shellState(), WORKSPACE_APP_CATALOG));
  readonly isMobileMode = computed(() => this.viewport().width < 768);

  private detectInitialShellMode(): ShellRuntimeMode {
    if (typeof window === 'undefined') return 'workspace';
    let stored: string | null = null;
    try { stored = window.localStorage.getItem(SHELL_MODE_STORAGE_KEY); } catch { stored = null; }
    return resolveShellRuntimeMode({ querySearch: window.location.search, storedValue: stored, defaultMode: 'workspace' });
  }

  private readViewport(): ViewportSize {
    if (typeof window === 'undefined') return { width: 1416, height: 740 };
    return {
      width: Math.max(320, window.innerWidth - 24),
      height: Math.max(360, window.innerHeight - 160)
    };
  }

  private buildStarterWorkspace(): WorkspaceShellState {
    const vp = this.readViewport();
    let state = createInitialWorkspaceState(vp);
    const dash = WORKSPACE_APP_CATALOG.find(a => a.id === 'ppstok.dashboard')!;
    const r1 = openOrFocusAppWindow(state, dash, vp);
    state = r1.state;
    if (dash.tab) this.ui.activeTab.set(dash.tab);
    return vp.width >= 1024 ? toggleMaximizeWindow(state, r1.windowId, vp) : state;
  }

  setShellMode(mode: ShellRuntimeMode): void {
    this.shellMode.set(mode);
    if (typeof window !== 'undefined') {
      try { window.localStorage.setItem(SHELL_MODE_STORAGE_KEY, mode); } catch { /* private mode fallback */ }
    }
  }

  syncViewport(): void {
    const vp = this.readViewport();
    this.viewport.set(vp);
    this.shellState.update(s => reclampAllWindowsForViewport(s, vp));
  }

  openApp(appId: string): void {
    const app = WORKSPACE_APP_CATALOG.find(a => a.id === appId);
    if (!app) return;
    if (app.tab) this.ui.activeTab.set(app.tab);
    const res = openOrFocusAppWindow(this.shellState(), app, this.viewport());
    this.shellState.set(res.state);
    this.contextMenu.set(null);
    this.isAppLauncherOpen.set(false);
    const pres = resolveAppPresentation(app, this.viewport().width);
    this.statusBanner.set(`${app.label} (${pres}) odaklandı`);
  }

  focusWindow(windowId: string): void {
    this.shellState.update(s => focusWindow(s, windowId));
    const win = this.shellState().windows.find(w => w.id === windowId);
    const app = win ? WORKSPACE_APP_CATALOG.find(a => a.id === win.appId) : undefined;
    if (app?.tab) this.ui.activeTab.set(app.tab);
    this.contextMenu.set(null);
  }

  moveWindow(windowId: string, x: number, y: number): void {
    const win = this.shellState().windows.find(w => w.id === windowId);
    if (!win) return;
    this.shellState.update(s => moveOrResizeWindow(s, windowId, { ...win.bounds, x, y }, this.viewport()));
  }

  toggleMaximize(windowId: string): void {
    this.shellState.update(s => toggleMaximizeWindow(s, windowId, this.viewport()));
  }

  minimize(windowId: string): void {
    this.shellState.update(s => minimizeWindow(s, windowId));
  }

  restore(windowId: string): void {
    this.shellState.update(s => restoreWindow(s, windowId, this.viewport()));
  }

  snap(windowId: string, region: SnapRegion): void {
    const previewed = beginSnapPreview(this.shellState(), windowId, region);
    this.shellState.set(commitSnap(previewed, windowId, this.viewport()));
  }

  close(windowId: string): void {
    const res = requestCloseWindow(this.shellState(), windowId, false);
    this.shellState.set(res.state);
    if (!res.closed && res.blockedReason) this.statusBanner.set(res.blockedReason);
  }

  splitTopTwo(): void {
    const wins = this.visibleWindows();
    if (wins.length < 2) {
      this.openApp('ppstok.receiving');
    }
    const current = this.visibleWindows();
    if (current.length >= 2) {
      this.shellState.update(s => applySplitLayout(s, 'vertical', current[0].id, current[1].id, 0.5, this.viewport()));
      this.statusBanner.set('Dikey bölünmüş düzen (50/50) uygulandı');
    }
  }

  createDesktop(): void {
    const count = this.shellState().workspaces.length + 1;
    const created = createWorkspaceDesktop(this.shellState(), `Masaüstü ${count}`);
    this.shellState.set(created.state);
    this.statusBanner.set(`Masaüstü ${count} oluşturuldu`);
  }

  switchDesktop(workspaceId: string): void {
    this.shellState.update(s => switchWorkspaceDesktop(s, workspaceId));
    this.contextMenu.set(null);
  }

  toggleThemeMode(): void {
    this.theme.update(t => ({ ...t, mode: (t.mode === 'dark-graphite' ? 'light' : 'dark-graphite') as ThemeModeToken }));
  }

  cycleDensity(): void {
    const order: readonly DensityToken[] = ['comfortable', 'standard', 'compact'];
    this.theme.update(t => ({ ...t, density: order[(order.indexOf(t.density) + 1) % order.length] }));
  }

  toggleReducedTransparency(): void {
    this.theme.update(t => ({ ...t, transparency: (t.transparency === 'standard' ? 'reduced' : 'standard') as TransparencyModeToken }));
  }

  openContextMenu(x: number, y: number, target: ContextMenuTarget, windowId?: string): void {
    const pos = computeClampedMenuPosition(x, y, 220, 180, this.viewport());
    const actions = buildContextMenuActions(target, { canWriteStock: true, hasFocusedWindow: this.visibleWindows().length > 0 });
    this.contextMenu.set({ x: pos.x, y: pos.y, target, windowId, actions });
  }

  dismissContextMenu(): void {
    this.contextMenu.set(null);
  }

  resetLayout(): void {
    this.shellState.set(this.buildStarterWorkspace());
    this.contextMenu.set(null);
    this.statusBanner.set('Varsayılan çalışma alanı düzenine sıfırlandı');
  }

  toggleCommandPalette(open?: boolean): void {
    this.contextMenu.set(null);
    this.isCommandPaletteOpen.set(open ?? !this.isCommandPaletteOpen());
  }

  openAppearanceStudio(): void {
    this.contextMenu.set(null);
    this.isCommandPaletteOpen.set(false);
    this.isAppearanceStudioOpen.set(true);
  }

  previewAppearance(patch: Partial<AppearancePreferences>): void {
    this.appearanceSession.update(s => updateAppearanceDraft(s, patch));
    const d = this.appearanceSession().draft;
    this.theme.set({ ...this.theme(), mode: d.themeMode, accent: d.accentId, density: d.density, transparency: d.transparencyMode, motion: d.motionMode });
  }

  applyAppearance(): void {
    this.appearanceSession.update(s => applyAppearanceDraft(s));
    this.isAppearanceStudioOpen.set(false);
    this.statusBanner.set('Görünüm tercihleri uygulandı');
  }

  cancelAppearance(): void {
    this.appearanceSession.update(s => cancelAppearanceDraft(s));
    const c = this.appearanceSession().committed;
    this.theme.set({ ...this.theme(), mode: c.themeMode, accent: c.accentId, density: c.density, transparency: c.transparencyMode, motion: c.motionMode });
    this.isAppearanceStudioOpen.set(false);
  }

  resetAppearance(): void {
    this.appearanceSession.update(s => resetAppearanceToDefault(s));
    const c = this.appearanceSession().committed;
    this.theme.set({ ...this.theme(), mode: c.themeMode, accent: c.accentId, density: c.density, transparency: c.transparencyMode, motion: c.motionMode });
    this.statusBanner.set('Görünüm varsayılan ayarlara sıfırlandı');
  }
}
