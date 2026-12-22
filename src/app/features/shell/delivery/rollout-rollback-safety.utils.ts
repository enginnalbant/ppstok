export type ShellFeatureFlagId =
  | 'shell-v2'
  | 'window-manager'
  | 'liquid-effects'
  | 'three-background'
  | 'ai-workspace-suggestions';

export type RolloutCohort = 'internal-test' | 'selected-operators' | 'wider-users' | 'default-shell';

export interface ShellFeatureFlagContract {
  readonly flag: ShellFeatureFlagId;
  readonly defaultEnabled: boolean;
  readonly minimumCohort: RolloutCohort;
  readonly telemetryEvent: string;
  readonly rollbackAction: string;
  readonly requiresBackendMigration: false;
}

export const SHELL_FEATURE_FLAGS: Readonly<Record<ShellFeatureFlagId, ShellFeatureFlagContract>> = {
  'shell-v2': {
    flag: 'shell-v2',
    defaultEnabled: false,
    minimumCohort: 'internal-test',
    telemetryEvent: 'shell_v2_activation',
    rollbackAction: 'URL ?shell=legacy veya bayrak kapatma ile klasik kabuğa dön; iş verisi korunur.',
    requiresBackendMigration: false
  },
  'window-manager': {
    flag: 'window-manager',
    defaultEnabled: false,
    minimumCohort: 'internal-test',
    telemetryEvent: 'shell_window_manager_state',
    rollbackAction: 'Aktif uygulamayı tam sayfa (full-page) rotasında aç; pencere durumunu atla.',
    requiresBackendMigration: false
  },
  'liquid-effects': {
    flag: 'liquid-effects',
    defaultEnabled: false,
    minimumCohort: 'selected-operators',
    telemetryEvent: 'shell_liquid_effects_mode',
    rollbackAction: 'liquidGL kapatılıp CSS buzlu cam / opak geri dönüşe geçilir; kabuk korunur.',
    requiresBackendMigration: false
  },
  'three-background': {
    flag: 'three-background',
    defaultEnabled: false,
    minimumCohort: 'selected-operators',
    telemetryEvent: 'shell_z0_3d_scene',
    rollbackAction: 'Z0 katmanı statik CSS gradyan duvar kâğıdına döner.',
    requiresBackendMigration: false
  },
  'ai-workspace-suggestions': {
    flag: 'ai-workspace-suggestions',
    defaultEnabled: false,
    minimumCohort: 'wider-users',
    telemetryEvent: 'shell_ai_workspace_suggestion',
    rollbackAction: 'Yalnızca AI yerleşim önerileri kapatılır; AI Asistan ve çekirdek ERP çalışır.',
    requiresBackendMigration: false
  }
};

const COHORT_ORDER: readonly RolloutCohort[] = [
  'internal-test',
  'selected-operators',
  'wider-users',
  'default-shell'
];

export function isFlagEligibleForCohort(
  flag: ShellFeatureFlagId,
  cohort: RolloutCohort,
  explicitOverride?: boolean
): boolean {
  if (typeof explicitOverride === 'boolean') return explicitOverride;
  const spec = SHELL_FEATURE_FLAGS[flag];
  return COHORT_ORDER.indexOf(cohort) >= COHORT_ORDER.indexOf(spec.minimumCohort) && spec.defaultEnabled;
}

export interface RollbackRouteResult {
  readonly targetUrl: string;
  readonly shellMode: 'legacy';
  readonly preservedAppRoute: string;
  readonly businessDataUntouched: true;
}

/**
 * Ensures rollback from ?shell=workspace returns to legacy shell on the exact active app route
 * without stranding windows or modifying any business records.
 */
export function resolveRollbackRoute(activeAppRoute: string): RollbackRouteResult {
  const cleanRoute = activeAppRoute.startsWith('/') ? activeAppRoute : `/${activeAppRoute}`;
  const separator = cleanRoute.includes('?') ? '&' : '?';
  return {
    targetUrl: `${cleanRoute}${separator}shell=legacy`,
    shellMode: 'legacy',
    preservedAppRoute: cleanRoute,
    businessDataUntouched: true
  };
}

export interface PreferenceMigrationOutcome {
  readonly schemaVersion: number;
  readonly action: 'kept' | 'migrated' | 'reset-presentation-only';
  readonly businessDataUntouched: true;
  readonly recoverySnapshotStored: boolean;
}

export function evaluateWorkspacePreferenceMigration(
  storedSchemaVersion: number | null,
  currentSchemaVersion = 1
): PreferenceMigrationOutcome {
  if (storedSchemaVersion === currentSchemaVersion) {
    return { schemaVersion: currentSchemaVersion, action: 'kept', businessDataUntouched: true, recoverySnapshotStored: false };
  }
  if (storedSchemaVersion !== null && storedSchemaVersion > 0 && storedSchemaVersion < currentSchemaVersion) {
    return { schemaVersion: currentSchemaVersion, action: 'migrated', businessDataUntouched: true, recoverySnapshotStored: true };
  }
  return {
    schemaVersion: currentSchemaVersion,
    action: 'reset-presentation-only',
    businessDataUntouched: true,
    recoverySnapshotStored: storedSchemaVersion !== null
  };
}
