import type { AppDefinition } from './workspace-app-catalog.types';
import type {
  ContextMenuAction,
  ContextMenuTarget,
  DockItemState,
  WorkspaceShellState
} from './workspace-interaction.types';

export interface ContextMenuPermissionHints {
  readonly canWriteStock: boolean;
  readonly hasFocusedWindow: boolean;
}

export function buildContextMenuActions(
  target: ContextMenuTarget,
  hints: ContextMenuPermissionHints
): readonly ContextMenuAction[] {
  switch (target) {
    case 'empty-workspace':
      return [
        { id: 'new-workspace', label: 'Yeni Çalışma Alanı Aç', shortcut: 'Ctrl+Alt+N', enabled: true },
        { id: 'open-appearance', label: 'Görünüm Stüdyosu', shortcut: 'Alt+,', enabled: true },
        { id: 'reset-layout', label: 'Varsayılan Düzene Sıfırla', enabled: true }
      ];
    case 'dock-item':
      return [
        { id: 'dock-open', label: 'Aç / Odakla', shortcut: 'Enter', enabled: true },
        { id: 'dock-pin-toggle', label: 'Dock Sabitlemesini Değiştir', enabled: true },
        { id: 'dock-close-all', label: 'Açık Pencereleri Kapat', enabled: hints.hasFocusedWindow, disabledReason: hints.hasFocusedWindow ? undefined : 'Açık pencere yok' }
      ];
    case 'window-titlebar':
      return [
        { id: 'win-snap-left', label: 'Sola Yasla', shortcut: 'Alt+Left', enabled: true },
        { id: 'win-snap-right', label: 'Sağa Yasla', shortcut: 'Alt+Right', enabled: true },
        { id: 'win-maximize', label: 'Tam Ekran / Geri Yükle', shortcut: 'Alt+Enter', enabled: true },
        { id: 'win-minimize', label: 'Simge Durumuna Küçült', shortcut: 'Alt+M', enabled: true },
        { id: 'win-close', label: 'Pencereyi Kapat', shortcut: 'Alt+W', enabled: true }
      ];
    case 'app-content':
      return [
        { id: 'content-copy', label: 'Seçimi Kopyala', shortcut: 'Ctrl+C', enabled: true },
        {
          id: 'content-quick-stock',
          label: 'Hızlı Stok Hareketi Oluştur',
          shortcut: 'Ctrl+Shift+M',
          enabled: hints.canWriteStock,
          disabledReason: hints.canWriteStock ? undefined : 'Stok yazma yetkisi (write_stock) gereklidir.'
        }
      ];
  }
}

export function computeDockItems(
  state: WorkspaceShellState,
  catalog: readonly AppDefinition[]
): readonly DockItemState[] {
  const activeWindows = state.windows.filter(w => w.workspaceId === state.activeWorkspaceId);
  return catalog
    .filter(app => app.pinnedByDefault || activeWindows.some(w => w.appId === app.id))
    .map(app => {
      const instances = activeWindows.filter(w => w.appId === app.id);
      const isFocused = instances.some(w => w.id === state.focusedWindowId);
      const isMinimized = instances.length > 0 && instances.every(w => w.state === 'minimized');
      return {
        appId: app.id,
        label: app.label,
        icon: app.icon,
        isPinned: app.pinnedByDefault,
        isOpen: instances.length > 0,
        isFocused,
        isMinimized,
        openCount: instances.length
      };
    });
}
