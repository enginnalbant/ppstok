export type GlassIconSize = 14 | 16 | 20 | 24;

export interface HybridIconDefinition {
  readonly name: string;
  readonly source: 'lucide-svg' | 'ppstok-svg';
  readonly paths: readonly string[];
  readonly category: 'navigation' | 'action' | 'status' | 'erp' | 'workspace';
}

/**
 * Hybrid single-stroke (1.5px) icon registry uniting Lucide-compatible paths and PPSTOK ERP icons.
 * Strictly currentColor, zero emoji, 14/16/20/24px scale.
 */
export const HYBRID_ICON_REGISTRY: Readonly<Record<string, HybridIconDefinition>> = {
  search: { name: 'search', source: 'lucide-svg', category: 'action', paths: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z', 'm21 21-4.3-4.3'] },
  command: { name: 'command', source: 'lucide-svg', category: 'workspace', paths: ['M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3'] },
  layers: { name: 'layers', source: 'lucide-svg', category: 'workspace', paths: ['m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z', 'm2 12 8.58 3.91a2 2 0 0 0 1.66 0L22 12', 'm2 17 8.58 3.91a2 2 0 0 0 1.66 0L22 17'] },
  sparkles: { name: 'sparkles', source: 'lucide-svg', category: 'erp', paths: ['M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z'] },
  package: { name: 'package', source: 'lucide-svg', category: 'erp', paths: ['M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z', 'M12 22V12', 'm3.3 7 8.7 5 8.7-5'] },
  truck: { name: 'truck', source: 'lucide-svg', category: 'erp', paths: ['M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2', 'M15 18H9', 'M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14', 'M7 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z', 'M19 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z'] },
  check: { name: 'check', source: 'lucide-svg', category: 'status', paths: ['M20 6 9 17l-5-5'] },
  'check-circle': { name: 'check-circle', source: 'lucide-svg', category: 'status', paths: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'm9 11 3 3L22 4'] },
  'alert-triangle': { name: 'alert-triangle', source: 'lucide-svg', category: 'status', paths: ['m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3', 'M12 9v4', 'M12 17h.01'] },
  'alert-circle': { name: 'alert-circle', source: 'lucide-svg', category: 'status', paths: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z', 'M12 8v4', 'M12 16h.01'] },
  info: { name: 'info', source: 'lucide-svg', category: 'status', paths: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z', 'M12 16v-4', 'M12 8h.01'] },
  x: { name: 'x', source: 'lucide-svg', category: 'action', paths: ['M18 6 6 18', 'm6 6 12 12'] },
  plus: { name: 'plus', source: 'lucide-svg', category: 'action', paths: ['M5 12h14', 'M12 5v14'] },
  sliders: { name: 'sliders', source: 'lucide-svg', category: 'action', paths: ['M21 4h-7', 'M10 4H3', 'M21 12h-9', 'M8 12H3', 'M21 20h-5', 'M12 20H3', 'M14 2v4', 'M8 10v4', 'M16 18v4'] },
  'chevron-down': { name: 'chevron-down', source: 'lucide-svg', category: 'navigation', paths: ['m6 9 6 6 6-6'] },
  sun: { name: 'sun', source: 'lucide-svg', category: 'workspace', paths: ['M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M12 2v2', 'M12 20v2', 'm4.93 4.93 1.41 1.41', 'm17.66 17.66 1.41 1.41', 'M2 12h2', 'M20 12h2', 'm6.34 17.66-1.41 1.41', 'm19.07 4.93-1.41 1.41'] },
  moon: { name: 'moon', source: 'lucide-svg', category: 'workspace', paths: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'] },
  bell: { name: 'bell', source: 'lucide-svg', category: 'navigation', paths: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'] },
  'layout-grid': { name: 'layout-grid', source: 'lucide-svg', category: 'navigation', paths: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M14 14h7v7h-7z', 'M3 14h7v7H3z'] },
  columns: { name: 'columns', source: 'lucide-svg', category: 'workspace', paths: ['M12 3v18', 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z'] },
  shield: { name: 'shield', source: 'lucide-svg', category: 'erp', paths: ['M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z'] },
  database: { name: 'database', source: 'lucide-svg', category: 'erp', paths: ['M12 8c4.97 0 9-1.34 9-3s-4.03-3-9-3-9 1.34-9 3 4.03 3 9 3Z', 'M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5', 'M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3'] },
  'file-text': { name: 'file-text', source: 'lucide-svg', category: 'erp', paths: ['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z', 'M14 2v4a2 2 0 0 0 2 2h4', 'M10 9H8', 'M16 13H8', 'M16 17H8'] },
  'arrow-up-right': { name: 'arrow-up-right', source: 'lucide-svg', category: 'action', paths: ['M7 7h10v10', 'M7 17 17 7'] },
  minus: { name: 'minus', source: 'lucide-svg', category: 'action', paths: ['M5 12h14'] },
  maximize: { name: 'maximize', source: 'lucide-svg', category: 'workspace', paths: ['M8 3H5a2 2 0 0 0-2 2v3', 'M21 8V5a2 2 0 0 0-2-2h-3', 'M3 16v3a2 2 0 0 0 2 2h3', 'M16 21h3a2 2 0 0 0 2-2v-3'] },
  calendar: { name: 'calendar', source: 'lucide-svg', category: 'action', paths: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'] },
  filter: { name: 'filter', source: 'lucide-svg', category: 'action', paths: ['M22 3H2l8 9.46V19l4 2v-8.54L22 3z'] }
};

export type HybridIconName = string;

export function resolveHybridIcon(name: string): HybridIconDefinition {
  return HYBRID_ICON_REGISTRY[name] ?? HYBRID_ICON_REGISTRY['info'];
}
