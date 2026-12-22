export type PointerOperationId =
  | 'window-drag'
  | 'window-resize'
  | 'window-split'
  | 'dock-launch'
  | 'context-menu'
  | 'split-divider-adjust';

export interface KeyboardAlternativeContract {
  readonly operation: PointerOperationId;
  readonly shortcut: string;
  readonly menuPath: string;
  readonly liveAnnouncementTemplate: string;
}

export const POINTER_KEYBOARD_ALTERNATIVES: Readonly<Record<PointerOperationId, KeyboardAlternativeContract>> = {
  'window-drag': {
    operation: 'window-drag',
    shortcut: 'Alt+Arrow / Ctrl+K',
    menuPath: 'Pencere Menüsü > Konumlandır',
    liveAnnouncementTemplate: 'Pencere konumu güncellendi.'
  },
  'window-resize': {
    operation: 'window-resize',
    shortcut: 'Alt+Shift+Arrow',
    menuPath: 'Pencere Menüsü > Büyüt / Geri Yükle',
    liveAnnouncementTemplate: 'Pencere boyutu güncellendi.'
  },
  'window-split': {
    operation: 'window-split',
    shortcut: 'Alt+S / Ctrl+K',
    menuPath: 'Üst Çubuk > Böl (50/50)',
    liveAnnouncementTemplate: 'Bölünmüş görünüm etkinleştirildi.'
  },
  'dock-launch': {
    operation: 'dock-launch',
    shortcut: 'Tab + Enter / Alt+1..9',
    menuPath: 'Uygulama Dock',
    liveAnnouncementTemplate: 'Uygulama açıldı veya odaklandı.'
  },
  'context-menu': {
    operation: 'context-menu',
    shortcut: 'Shift+F10 / ContextMenu',
    menuPath: 'Komut Paleti (Ctrl+K)',
    liveAnnouncementTemplate: 'Bağlam menüsü açıldı.'
  },
  'split-divider-adjust': {
    operation: 'split-divider-adjust',
    shortcut: 'ArrowLeft / ArrowRight',
    menuPath: 'Bölünmüş Görünüm Ayırıcı',
    liveAnnouncementTemplate: 'Bölme oranı güncellendi.'
  }
};

export interface TargetSizeAuditInput {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly pointerType: 'coarse' | 'fine';
}

export function evaluateTouchTargetCompliance(input: TargetSizeAuditInput): {
  passed: boolean;
  minRequiredPx: number;
} {
  const minRequiredPx = input.pointerType === 'coarse' ? 44 : 28;
  return {
    passed: input.widthPx >= minRequiredPx && input.heightPx >= minRequiredPx,
    minRequiredPx
  };
}

export interface LiveAnnouncementEvent {
  readonly kind: 'token-stream' | 'milestone' | 'validation-error' | 'window-state';
  readonly message: string;
  readonly timestampMs: number;
}

/**
 * Prevents screen-reader live-region flooding by suppressing raw per-token AI stream updates
 * and throttling repetitive non-urgent announcements.
 */
export function shouldAnnounceLiveRegion(
  event: LiveAnnouncementEvent,
  lastAnnouncedMs: number,
  minIntervalMs = 800
): { announce: boolean; politeness: 'off' | 'polite' | 'assertive' } {
  if (!event.message.trim() || event.kind === 'token-stream') {
    return { announce: false, politeness: 'off' };
  }
  if (event.kind === 'validation-error') {
    return { announce: true, politeness: 'assertive' };
  }
  if (event.timestampMs - lastAnnouncedMs < minIntervalMs) {
    return { announce: false, politeness: 'off' };
  }
  return { announce: true, politeness: 'polite' };
}

export function hasCompleteKeyboardAlternatives(): boolean {
  return Object.values(POINTER_KEYBOARD_ALTERNATIVES).every(
    item => item.shortcut.trim().length > 0 && item.menuPath.trim().length > 0
  );
}
