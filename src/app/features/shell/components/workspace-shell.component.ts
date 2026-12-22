import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import { WORKSPACE_APP_CATALOG } from '../logic/workspace-app-catalog.utils';
import type { ContextMenuAction, WorkspaceWindowInstance } from '../logic/workspace-interaction.types';
import { WorkspacePlatformService } from '../services/workspace-platform.service';

/**
 * Interactive Workspace Shell Host (?shell=workspace).
 * Enforces:
 *   - Structural Z0..Z9 layers NEVER apply liquid glass.
 *   - Components mounted ON TOP of layers (Header, Dock, Window Chrome, Cards, Context Menu) use Liquid Glass.
 */
@Component({
  selector: 'app-workspace-shell',
  standalone: true,
  templateUrl: './workspace-shell.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:resize)': 'platform.syncViewport()',
    '(document:keydown.escape)': 'platform.dismissContextMenu()'
  }
})
export class WorkspaceShellComponent implements OnInit, OnDestroy {
  readonly platform = inject(WorkspacePlatformService);
  readonly store = inject(AppStoreService);

  private dragWinId: string | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;

  private readonly onPointerMove = (ev: PointerEvent): void => {
    if (!this.dragWinId) return;
    this.platform.moveWindow(this.dragWinId, ev.clientX - this.dragOffsetX, ev.clientY - this.dragOffsetY);
  };

  private readonly onPointerUp = (): void => {
    this.dragWinId = null;
  };

  ngOnInit(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
      window.addEventListener('pointercancel', this.onPointerUp);
    }
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerup', this.onPointerUp);
      window.removeEventListener('pointercancel', this.onPointerUp);
    }
  }

  appLabel(appId: string): string {
    return WORKSPACE_APP_CATALOG.find(a => a.id === appId)?.label ?? appId;
  }

  appIcon(appId: string): string {
    return WORKSPACE_APP_CATALOG.find(a => a.id === appId)?.icon ?? 'apps';
  }

  appPrimaryTask(appId: string): string {
    return WORKSPACE_APP_CATALOG.find(a => a.id === appId)?.primaryTask ?? '';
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

  runContextAction(action: ContextMenuAction): void {
    const menu = this.platform.contextMenu();
    this.platform.dismissContextMenu();
    if (!action.enabled) return;
    if (action.id === 'new-workspace') this.platform.createDesktop();
    else if (action.id === 'open-appearance') this.platform.openApp('ppstok.appearance-studio');
    else if (action.id === 'reset-layout') this.platform.resetLayout();
    else if (menu?.windowId && action.id === 'win-snap-left') this.platform.snap(menu.windowId, 'left');
    else if (menu?.windowId && action.id === 'win-snap-right') this.platform.snap(menu.windowId, 'right');
    else if (menu?.windowId && action.id === 'win-maximize') this.platform.toggleMaximize(menu.windowId);
    else if (menu?.windowId && action.id === 'win-minimize') this.platform.minimize(menu.windowId);
    else if (menu?.windowId && action.id === 'win-close') this.platform.close(menu.windowId);
  }
}
