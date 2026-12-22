import { NgTemplateOutlet } from '@angular/common';
import { AfterViewInit, ChangeDetectionStrategy, Component, OnDestroy, OnInit, TemplateRef, inject, input } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import { GlassToastHostComponent } from '../glasscn/glass-toast-host.component';
import { GlassMotionRuntimeEngine } from '../liquid-glass/glass-motion-runtime.engine';
import { LiquidGlassRuntimeEngine } from '../liquid-glass/liquid-glass-runtime.engine';
import { Z0EnvironmentComponent } from '../liquid-glass/z0-environment.component';
import { Z0ThreeBackgroundEngine } from '../liquid-glass/z0-three-background.engine';
import type { ShellCommandDefinition } from '../logic/command-registry.utils';
import { WORKSPACE_APP_CATALOG } from '../logic/workspace-app-catalog.utils';
import type { ContextMenuAction, WorkspaceWindowInstance } from '../logic/workspace-interaction.types';
import { WorkspacePlatformService } from '../services/workspace-platform.service';
import { AppearanceStudioComponent } from './appearance-studio.component';
import { CommandPaletteComponent } from './command-palette.component';
import { WorkspaceAppLauncherComponent } from './workspace-app-launcher.component';

@Component({
  selector: 'app-workspace-shell',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    Z0EnvironmentComponent,
    CommandPaletteComponent,
    AppearanceStudioComponent,
    WorkspaceAppLauncherComponent,
    GlassToastHostComponent
  ],
  templateUrl: './workspace-shell.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:resize)': 'platform.syncViewport()',
    '(document:keydown.escape)': 'onEscape()',
    '(document:keydown.control.k)': 'onShortcutPalette($event)'
  }
})
export class WorkspaceShellComponent implements OnInit, AfterViewInit, OnDestroy {
  readonly activeAppTemplate = input<TemplateRef<unknown> | null>(null);
  readonly globalModalsTemplate = input<TemplateRef<unknown> | null>(null);
  readonly platform = inject(WorkspacePlatformService);
  readonly store = inject(AppStoreService);
  readonly liquidGl = inject(LiquidGlassRuntimeEngine);
  private readonly motion = inject(GlassMotionRuntimeEngine);
  private readonly threeBg = inject(Z0ThreeBackgroundEngine);

  private dragWinId: string | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;

  private readonly onPointerMove = (ev: PointerEvent): void => {
    if (!this.dragWinId) return;
    this.platform.moveWindow(this.dragWinId, ev.clientX - this.dragOffsetX, ev.clientY - this.dragOffsetY);
  };
  private readonly onPointerUp = (): void => { this.dragWinId = null; };

  ngOnInit(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
      window.addEventListener('pointercancel', this.onPointerUp);
    }
  }

  ngAfterViewInit(): void {
    void this.liquidGl.attachSurface('shell-header', '#pp-lg-header-lens', 'glass-toolbar', { zIndex: 399 });
    void this.liquidGl.attachSurface('shell-dock', '#pp-lg-dock-lens', 'glass-floating', { zIndex: 399 });
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerup', this.onPointerUp);
      window.removeEventListener('pointercancel', this.onPointerUp);
    }
    this.liquidGl.disposeAll();
    this.motion.cancelAll();
    this.threeBg.dispose();
  }

  appLabel(appId: string): string { return WORKSPACE_APP_CATALOG.find(a => a.id === appId)?.label ?? appId; }
  appIcon(appId: string): string { return WORKSPACE_APP_CATALOG.find(a => a.id === appId)?.icon ?? 'apps'; }
  appPrimaryTask(appId: string): string { return WORKSPACE_APP_CATALOG.find(a => a.id === appId)?.primaryTask ?? ''; }

  toggleLiquidGpu(): void {
    const next = !this.liquidGl.gpuEnabled();
    this.liquidGl.setGpuEnabled(next);
    if (next) {
      void this.liquidGl.attachSurface('shell-header', '#pp-lg-header-lens', 'glass-toolbar', { zIndex: 399 });
      void this.liquidGl.attachSurface('shell-dock', '#pp-lg-dock-lens', 'glass-floating', { zIndex: 399 });
    }
  }

  startDrag(ev: PointerEvent, win: WorkspaceWindowInstance): void {
    if (this.platform.isMobileMode() || win.state === 'maximized') return;
    this.platform.focusWindow(win.id);
    this.dragWinId = win.id;
    this.dragOffsetX = ev.clientX - win.bounds.x;
    this.dragOffsetY = ev.clientY - win.bounds.y;
  }

  onStageContextMenu(ev: MouseEvent): void {
    ev.preventDefault();
    this.platform.openContextMenu(ev.clientX, ev.clientY, 'empty-workspace');
  }

  onWindowContextMenu(ev: MouseEvent, win: WorkspaceWindowInstance): void {
    ev.preventDefault();
    ev.stopPropagation();
    this.platform.openContextMenu(ev.clientX, ev.clientY, 'window-titlebar', win.id);
  }

  onEscape(): void {
    this.platform.dismissContextMenu();
    this.platform.isAppLauncherOpen.set(false);
  }

  runContextAction(action: ContextMenuAction): void {
    const menu = this.platform.contextMenu();
    this.platform.dismissContextMenu();
    if (!action.enabled) return;
    if (action.id === 'new-workspace') this.platform.createDesktop();
    else if (action.id === 'open-appearance') this.platform.openAppearanceStudio();
    else if (action.id === 'reset-layout') this.platform.resetLayout();
    else if (menu?.windowId && action.id === 'win-snap-left') this.platform.snap(menu.windowId, 'left');
    else if (menu?.windowId && action.id === 'win-snap-right') this.platform.snap(menu.windowId, 'right');
    else if (menu?.windowId && action.id === 'win-maximize') this.platform.toggleMaximize(menu.windowId);
    else if (menu?.windowId && action.id === 'win-minimize') this.platform.minimize(menu.windowId);
    else if (menu?.windowId && action.id === 'win-close') this.platform.close(menu.windowId);
  }

  onShortcutPalette(ev: Event): void {
    ev.preventDefault();
    this.platform.toggleCommandPalette();
  }

  runPaletteCommand(cmd: ShellCommandDefinition): void {
    this.platform.toggleCommandPalette(false);
    if (cmd.targetAppId === 'ppstok.appearance-studio' || cmd.id === 'ws.appearance-studio') this.platform.openAppearanceStudio();
    else if (cmd.targetAppId) this.platform.openApp(cmd.targetAppId);
    else if (cmd.id === 'ws.split-50') this.platform.splitTopTwo();
    else if (cmd.id === 'ws.new-desktop') this.platform.createDesktop();
    else if (cmd.id === 'ws.toggle-theme') this.platform.toggleThemeMode();
    else if (cmd.id === 'ws.reset-layout') this.platform.resetLayout();
    else if (cmd.id === 'ws.legacy-shell') this.platform.setShellMode('legacy');
  }
}
