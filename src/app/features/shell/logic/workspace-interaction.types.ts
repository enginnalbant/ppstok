import type { AppMemoryPolicy } from './workspace-app-catalog.types';

export type WindowLifecycleState =
  | 'opening'
  | 'normal'
  | 'focused'
  | 'maximized'
  | 'minimized'
  | 'snapping'
  | 'closing'
  | 'closed'
  | 'error';

export type WorkspaceLifecycleState =
  | 'active'
  | 'inactive'
  | 'creating'
  | 'deleting'
  | 'restoring';

export type SnapRegion =
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'maximize';

export type SplitDirection = 'horizontal' | 'vertical';

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export interface WindowBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface NormalizedBounds extends WindowBounds {
  readonly normX: number;
  readonly normY: number;
  readonly normWidth: number;
  readonly normHeight: number;
}

export interface SplitLayoutState {
  readonly direction: SplitDirection;
  readonly ratio: number;
  readonly minPanePx: number;
  readonly primaryWindowId: string;
  readonly secondaryWindowId: string;
  readonly collapsedReason?: string;
}

export interface WorkspaceWindowInstance {
  readonly id: string;
  readonly appId: string;
  readonly workspaceId: string;
  readonly state: WindowLifecycleState;
  readonly bounds: NormalizedBounds;
  readonly restoreBounds: NormalizedBounds | null;
  readonly minWidth: number;
  readonly minHeight: number;
  readonly zIndex: number;
  readonly snapPreview: SnapRegion | null;
  readonly dirtyForm: boolean;
  readonly busyReason: string | null;
  readonly errorMessage: string | null;
  readonly memoryPolicy: AppMemoryPolicy;
}

export interface WorkspaceDesktop {
  readonly id: string;
  readonly name: string;
  readonly state: WorkspaceLifecycleState;
  readonly focusHistory: readonly string[];
  readonly splitLayout: SplitLayoutState | null;
}

export interface WorkspaceShellState {
  readonly workspaces: readonly WorkspaceDesktop[];
  readonly activeWorkspaceId: string;
  readonly windows: readonly WorkspaceWindowInstance[];
  readonly focusedWindowId: string | null;
  readonly nextZIndex: number;
  readonly nextWindowSeq: number;
}

export interface WindowOpenResult {
  readonly state: WorkspaceShellState;
  readonly windowId: string;
  readonly reusedExisting: boolean;
}

export interface WindowCloseResult {
  readonly state: WorkspaceShellState;
  readonly closed: boolean;
  readonly blockedReason?: string;
  readonly recommendedNextStep?: string;
}

export type DragInitiatorKind =
  | 'window-titlebar'
  | 'window-drag-handle'
  | 'table-cell'
  | 'text-selection'
  | 'form-control';

export type ContextMenuTarget =
  | 'empty-workspace'
  | 'dock-item'
  | 'window-titlebar'
  | 'app-content';

export interface ContextMenuAction {
  readonly id: string;
  readonly label: string;
  readonly shortcut?: string;
  readonly enabled: boolean;
  readonly disabledReason?: string;
}

export interface DockItemState {
  readonly appId: string;
  readonly label: string;
  readonly icon: string;
  readonly isPinned: boolean;
  readonly isOpen: boolean;
  readonly isFocused: boolean;
  readonly isMinimized: boolean;
  readonly openCount: number;
}
