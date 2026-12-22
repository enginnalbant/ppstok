export type TypographyRole =
  | 'display'
  | 'page-title'
  | 'section-title'
  | 'window-title'
  | 'body'
  | 'body-strong'
  | 'label'
  | 'helper'
  | 'caption'
  | 'numeric'
  | 'identifier'
  | 'code'
  | 'kpi';

export interface TypographySpec {
  readonly role: TypographyRole;
  readonly fontFamily: 'sans' | 'display' | 'mono';
  readonly sizeRem: number;
  readonly lineHeight: number;
  readonly weight: number;
  readonly tabularNums: boolean;
}

export const TYPOGRAPHY_ROLES: Readonly<Record<TypographyRole, TypographySpec>> = {
  display: { role: 'display', fontFamily: 'display', sizeRem: 2.0, lineHeight: 1.2, weight: 700, tabularNums: false },
  'page-title': { role: 'page-title', fontFamily: 'display', sizeRem: 1.375, lineHeight: 1.28, weight: 600, tabularNums: false },
  'section-title': { role: 'section-title', fontFamily: 'sans', sizeRem: 1.0625, lineHeight: 1.35, weight: 600, tabularNums: false },
  'window-title': { role: 'window-title', fontFamily: 'sans', sizeRem: 0.875, lineHeight: 1.3, weight: 600, tabularNums: false },
  body: { role: 'body', fontFamily: 'sans', sizeRem: 0.9375, lineHeight: 1.5, weight: 400, tabularNums: false },
  'body-strong': { role: 'body-strong', fontFamily: 'sans', sizeRem: 0.9375, lineHeight: 1.5, weight: 600, tabularNums: false },
  label: { role: 'label', fontFamily: 'sans', sizeRem: 0.8125, lineHeight: 1.35, weight: 500, tabularNums: false },
  helper: { role: 'helper', fontFamily: 'sans', sizeRem: 0.75, lineHeight: 1.4, weight: 400, tabularNums: false },
  caption: { role: 'caption', fontFamily: 'sans', sizeRem: 0.75, lineHeight: 1.35, weight: 500, tabularNums: false },
  numeric: { role: 'numeric', fontFamily: 'sans', sizeRem: 0.875, lineHeight: 1.35, weight: 500, tabularNums: true },
  identifier: { role: 'identifier', fontFamily: 'mono', sizeRem: 0.8125, lineHeight: 1.35, weight: 500, tabularNums: true },
  code: { role: 'code', fontFamily: 'mono', sizeRem: 0.8125, lineHeight: 1.45, weight: 400, tabularNums: true },
  kpi: { role: 'kpi', fontFamily: 'display', sizeRem: 1.5, lineHeight: 1.2, weight: 700, tabularNums: true }
};

export type SemanticIconId =
  | 'stock'
  | 'warehouse'
  | 'movement'
  | 'receiving'
  | 'purchasing'
  | 'order'
  | 'finance'
  | 'supplier'
  | 'fason'
  | 'planning'
  | 'scanner'
  | 'assistant'
  | 'activity'
  | 'appearance'
  | 'window-close'
  | 'window-maximize'
  | 'window-minimize'
  | 'window-split';

export type IconSizePx = 14 | 16 | 18 | 20 | 22 | 24 | 28 | 32;

export interface SemanticIconEntry {
  readonly id: SemanticIconId;
  readonly family: 'material-icons';
  readonly glyphName: string;
  readonly defaultSize: IconSizePx;
  readonly ariaLabelTr: string;
}

export const ICON_REGISTRY: Readonly<Record<SemanticIconId, SemanticIconEntry>> = {
  stock: { id: 'stock', family: 'material-icons', glyphName: 'inventory_2', defaultSize: 20, ariaLabelTr: 'Stok' },
  warehouse: { id: 'warehouse', family: 'material-icons', glyphName: 'warehouse', defaultSize: 20, ariaLabelTr: 'Depo' },
  movement: { id: 'movement', family: 'material-icons', glyphName: 'swap_horiz', defaultSize: 20, ariaLabelTr: 'Stok Hareketi' },
  receiving: { id: 'receiving', family: 'material-icons', glyphName: 'inventory', defaultSize: 20, ariaLabelTr: 'Mal Kabul' },
  purchasing: { id: 'purchasing', family: 'material-icons', glyphName: 'ballot', defaultSize: 20, ariaLabelTr: 'Satınalma' },
  order: { id: 'order', family: 'material-icons', glyphName: 'shopping_cart', defaultSize: 20, ariaLabelTr: 'Sipariş' },
  finance: { id: 'finance', family: 'material-icons', glyphName: 'account_balance_wallet', defaultSize: 20, ariaLabelTr: 'Finans' },
  supplier: { id: 'supplier', family: 'material-icons', glyphName: 'groups', defaultSize: 20, ariaLabelTr: 'Cari' },
  fason: { id: 'fason', family: 'material-icons', glyphName: 'precision_manufacturing', defaultSize: 20, ariaLabelTr: 'Fason' },
  planning: { id: 'planning', family: 'material-icons', glyphName: 'event_note', defaultSize: 20, ariaLabelTr: 'Planlama' },
  scanner: { id: 'scanner', family: 'material-icons', glyphName: 'qr_code_scanner', defaultSize: 20, ariaLabelTr: 'Tarayıcı' },
  assistant: { id: 'assistant', family: 'material-icons', glyphName: 'auto_awesome', defaultSize: 20, ariaLabelTr: 'AI Asistan' },
  activity: { id: 'activity', family: 'material-icons', glyphName: 'notifications', defaultSize: 20, ariaLabelTr: 'Aktivite Merkezi' },
  appearance: { id: 'appearance', family: 'material-icons', glyphName: 'tune', defaultSize: 20, ariaLabelTr: 'Görünüm Stüdyosu' },
  'window-close': { id: 'window-close', family: 'material-icons', glyphName: 'close', defaultSize: 16, ariaLabelTr: 'Kapat' },
  'window-maximize': { id: 'window-maximize', family: 'material-icons', glyphName: 'open_in_full', defaultSize: 16, ariaLabelTr: 'Tam Ekran' },
  'window-minimize': { id: 'window-minimize', family: 'material-icons', glyphName: 'minimize', defaultSize: 16, ariaLabelTr: 'Küçült' },
  'window-split': { id: 'window-split', family: 'material-icons', glyphName: 'vertical_split', defaultSize: 16, ariaLabelTr: 'Bölünmüş Görünüm' }
};

export function resolveSemanticIcon(id: SemanticIconId): SemanticIconEntry {
  return ICON_REGISTRY[id];
}

export function normalizeTurkishText(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR');
}
