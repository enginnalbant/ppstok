import { evaluateAccess, type AccessContext, type AppPermissionAction } from '../../../core/domain/access-control.utils';

export type CommandGroup = 'navigation' | 'workspace' | 'view' | 'operations' | 'destructive';
export type CommandOutcomeKind = 'completed' | 'navigation' | 'confirmation-required' | 'denied' | 'failed' | 'pending';

export interface ShellCommandDefinition {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  readonly group: CommandGroup;
  readonly shortcut?: string;
  readonly keywords: readonly string[];
  readonly requiredPermission?: AppPermissionAction;
  readonly destructive?: boolean;
  readonly requiresConfirmation?: boolean;
  readonly targetAppId?: string;
}

export interface CommandInvocationResult {
  readonly commandId: string;
  readonly outcome: CommandOutcomeKind;
  readonly message: string;
  readonly targetAppId?: string;
}

export const GLOBAL_COMMAND_REGISTRY: readonly ShellCommandDefinition[] = [
  { id: 'app.dashboard', label: 'Kontrol İstasyonunu Aç', icon: 'dashboard', group: 'navigation', shortcut: 'Alt+1', keywords: ['panel', 'dashboard', 'özet'], targetAppId: 'ppstok.dashboard' },
  { id: 'app.inventory', label: 'Stok Defterini Aç', icon: 'inventory_2', group: 'navigation', shortcut: 'Alt+2', keywords: ['stok', 'depo', 'envanter'], targetAppId: 'ppstok.inventory' },
  { id: 'app.receiving', label: 'Mal Kabul İstasyonunu Aç', icon: 'inventory', group: 'operations', shortcut: 'Alt+3', keywords: ['mal kabul', 'irsaliye', 'teslim'], requiredPermission: 'write_stock', targetAppId: 'ppstok.receiving' },
  { id: 'app.ai-assistant', label: 'AI İş Zekası Asistanı', icon: 'auto_awesome', group: 'navigation', shortcut: 'Alt+A', keywords: ['ai', 'asistan', 'rag'], targetAppId: 'ppstok.ai-assistant' },
  { id: 'app.activity-center', label: 'Aktivite Merkezini Aç', icon: 'notifications', group: 'navigation', shortcut: 'Alt+N', keywords: ['bildirim', 'uyarı', 'outbox'], targetAppId: 'ppstok.activity-center' },
  { id: 'ws.split-50', label: 'Pencereleri 50/50 Böl', icon: 'vertical_split', group: 'workspace', shortcut: 'Alt+S', keywords: ['böl', 'split', 'yan yana'] },
  { id: 'ws.new-desktop', label: 'Yeni Çalışma Alanı (Masaüstü) Oluştur', icon: 'add_to_queue', group: 'workspace', shortcut: 'Ctrl+Alt+N', keywords: ['masaüstü', 'workspace', 'yeni'] },
  { id: 'ws.appearance-studio', label: 'Görünüm Stüdyosunu Aç', icon: 'tune', group: 'view', shortcut: 'Alt+,', keywords: ['tema', 'cam', 'duvar kağıdı', 'yoğunluk'] },
  { id: 'ws.toggle-theme', label: 'Temayı Değiştir (Koyu Grafit / Açık)', icon: 'contrast', group: 'view', keywords: ['koyu', 'açık', 'dark', 'light'] },
  { id: 'ws.reset-layout', label: 'Çalışma Alanını Varsayılana Sıfırla', icon: 'restart_alt', group: 'destructive', keywords: ['sıfırla', 'reset'], destructive: true, requiresConfirmation: true },
  { id: 'ws.legacy-shell', label: 'Klasik Kabuğa Geri Dön', icon: 'exit_to_app', group: 'workspace', keywords: ['klasik', 'legacy', 'geri'] }
];

export function searchGlobalCommands(
  query: string,
  recentIds: readonly string[] = []
): readonly ShellCommandDefinition[] {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  if (!q) {
    return [...GLOBAL_COMMAND_REGISTRY].sort(
      (a, b) => (recentIds.includes(a.id) ? 0 : 1) - (recentIds.includes(b.id) ? 0 : 1)
    );
  }
  return GLOBAL_COMMAND_REGISTRY.filter(
    cmd =>
      cmd.label.toLocaleLowerCase('tr-TR').includes(q) ||
      cmd.keywords.some(k => k.toLocaleLowerCase('tr-TR').includes(q))
  );
}

/**
 * Re-checks permission at invocation time (even if authority changed after menu open).
 */
export function invokeRegisteredCommand(
  commandId: string,
  accessCtx: AccessContext | null,
  confirmed = false
): CommandInvocationResult {
  const cmd = GLOBAL_COMMAND_REGISTRY.find(c => c.id === commandId);
  if (!cmd) return { commandId, outcome: 'failed', message: `Komut bulunamadı: ${commandId}` };

  if (cmd.requiredPermission && accessCtx) {
    const decision = evaluateAccess(accessCtx, cmd.requiredPermission);
    if (!decision.allowed) {
      return { commandId, outcome: 'denied', message: decision.reason || 'Yetki reddedildi.' };
    }
  }
  if (cmd.requiresConfirmation && !confirmed) {
    return { commandId, outcome: 'confirmation-required', message: `'${cmd.label}' işlemi için açık onay gereklidir.` };
  }
  if (cmd.targetAppId) {
    return { commandId, outcome: 'navigation', message: `${cmd.label}`, targetAppId: cmd.targetAppId };
  }
  return { commandId, outcome: 'completed', message: `${cmd.label} uygulandı.` };
}
