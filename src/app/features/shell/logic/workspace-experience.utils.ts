import type { VisualCapabilityMode } from './shell-governance-guard.utils';

export type WorkspaceThemeMode = 'dark-graphite' | 'light';
export type WorkspaceAccentMode = 'cobalt-teal' | 'slate-blue' | 'emerald-signal';
export type WorkspaceDensity = 'compact' | 'comfortable' | 'spacious';
export type PointerClass = 'desktop' | 'touch';
export type WorkspaceSurfaceRole = 'chrome-glass' | 'content-surface' | 'overlay-glass';
export type GlassMaterialVariant = 'clear' | 'frosted' | 'subtle' | 'liquid' | 'opaque';

export interface WorkspaceExperienceProfile {
  readonly theme: WorkspaceThemeMode;
  readonly accent: WorkspaceAccentMode;
  readonly density: WorkspaceDensity;
  readonly gpuLensEnabled: boolean;
  readonly showDockLabels: boolean;
}

export interface WorkspaceExperienceSession {
  readonly active: WorkspaceExperienceProfile;
  readonly committed: WorkspaceExperienceProfile;
  readonly isPreviewing: boolean;
  readonly history: readonly WorkspaceExperienceProfile[];
}

export interface DensityFloorSpec {
  readonly density: WorkspaceDensity;
  readonly minFontSizePx: number;
  readonly minTargetPx: number;
  readonly maxChromeHeightPx: number;
  readonly rowHeightPx: number;
}

export interface SurfaceMaterialContract {
  readonly role: WorkspaceSurfaceRole;
  readonly glassVariant: GlassMaterialVariant;
  readonly allowGpuLens: boolean;
  readonly minContrastRatio: number;
}

export type OfflineDataClassification =
  | 'cached-read'
  | 'local-preference'
  | 'queued-operation'
  | 'server-authoritative';

export interface OfflineClassificationMeta {
  readonly id: OfflineDataClassification;
  readonly label: string;
  readonly description: string;
  readonly mutatesBusinessLedger: boolean;
}

/**
 * Default dark-graphite with blue/teal light accents; light mode is first-class.
 * References: glasscn-components/lib/glass-variants.ts, liquidGL/package/README.md, apple-design-skill/references/tokens.md.
 */
export const DEFAULT_EXPERIENCE_PROFILE: WorkspaceExperienceProfile = {
  theme: 'dark-graphite',
  accent: 'cobalt-teal',
  density: 'comfortable',
  gpuLensEnabled: true,
  showDockLabels: true
};

export const OFFLINE_DATA_CLASSIFICATIONS: Readonly<Record<OfflineDataClassification, OfflineClassificationMeta>> = {
  'cached-read': { id: 'cached-read', label: 'Önbellek Verisi', description: 'Son senkronizasyondan okunan salt-okunur kayıtlar.', mutatesBusinessLedger: false },
  'local-preference': { id: 'local-preference', label: 'Yerel Tercih', description: 'Cihaz içi çalışma alanı düzeni, tema ve yoğunluk ayarları.', mutatesBusinessLedger: false },
  'queued-operation': { id: 'queued-operation', label: 'Kuyrukta Bekleyen İşlem', description: 'Bağlantı geldiğinde sunucuya iletilecek taslak veya outbox işlemi.', mutatesBusinessLedger: true },
  'server-authoritative': { id: 'server-authoritative', label: 'Sunucu Otoritesi', description: 'Firestore/PostgreSQL üzerinde doğrulanmış resmi stok ve finans kaydı.', mutatesBusinessLedger: true }
};

export function previewExperiencePatch(
  base: WorkspaceExperienceProfile | WorkspaceExperienceSession,
  patch: Partial<WorkspaceExperienceProfile>
): WorkspaceExperienceSession {
  const session: WorkspaceExperienceSession =
    'active' in base ? base : { active: base, committed: base, isPreviewing: false, history: [] };
  return { ...session, active: { ...session.active, ...patch }, isPreviewing: true };
}

export function commitExperiencePatch(session: WorkspaceExperienceSession): WorkspaceExperienceSession {
  return {
    active: session.active,
    committed: session.active,
    isPreviewing: false,
    history: [...session.history.slice(-19), session.committed]
  };
}

export function undoExperienceChange(session: WorkspaceExperienceSession): WorkspaceExperienceSession {
  if (session.isPreviewing) return { ...session, active: session.committed, isPreviewing: false };
  if (session.history.length === 0) return session;
  const previous = session.history[session.history.length - 1];
  return { active: previous, committed: previous, isPreviewing: false, history: session.history.slice(0, -1) };
}

export function resetExperienceProfile(session: WorkspaceExperienceSession): WorkspaceExperienceSession {
  return {
    active: { ...DEFAULT_EXPERIENCE_PROFILE },
    committed: { ...DEFAULT_EXPERIENCE_PROFILE },
    isPreviewing: false,
    history: [...session.history.slice(-19), session.committed]
  };
}

export function validateDensityFloor(density: WorkspaceDensity, pointer: PointerClass): DensityFloorSpec {
  const desktopRows: Record<WorkspaceDensity, number> = { compact: 34, comfortable: 40, spacious: 48 };
  const fontMap: Record<WorkspaceDensity, number> = { compact: 13, comfortable: 14, spacious: 15 };
  return {
    density,
    minFontSizePx: Math.max(12, fontMap[density]),
    minTargetPx: pointer === 'touch' ? 44 : 28,
    maxChromeHeightPx: density === 'compact' ? 36 : 42,
    rowHeightPx: pointer === 'touch' ? Math.max(44, desktopRows[density]) : desktopRows[density]
  };
}

export function resolveSurfaceMaterialContract(
  role: WorkspaceSurfaceRole,
  capability: VisualCapabilityMode
): SurfaceMaterialContract {
  if (role === 'content-surface' || capability === 'reduced-a11y') {
    return { role, glassVariant: 'opaque', allowGpuLens: false, minContrastRatio: 4.5 };
  }
  if (role === 'chrome-glass') {
    return {
      role,
      glassVariant: capability === 'gpu-enhanced' ? 'liquid' : 'frosted',
      allowGpuLens: capability === 'gpu-enhanced',
      minContrastRatio: 4.5
    };
  }
  return { role, glassVariant: capability === 'gpu-enhanced' ? 'frosted' : 'subtle', allowGpuLens: false, minContrastRatio: 4.5 };
}
