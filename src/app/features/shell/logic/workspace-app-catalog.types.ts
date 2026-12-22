import type { AppPermissionAction } from '../../../core/domain/access-control.utils';
import type { AppTab } from '../../../core/state/app-ui.service';
import type { ObservableUiState } from './shell-governance-guard.utils';

export type AppPresentation = 'window' | 'full-page' | 'sheet' | 'panel';
export type AppInstancePolicy = 'singleton-focus' | 'multi-instance';
export type AppMemoryPolicy = 'retain-on-minimize' | 'suspend-on-minimize';
export type AppCategory =
  | 'overview'
  | 'inventory'
  | 'procurement'
  | 'finance'
  | 'operations'
  | 'ai'
  | 'system';

export interface AppWindowSize {
  readonly width: number;
  readonly height: number;
}

export interface AppPermissionDescriptor {
  readonly requiredAction: AppPermissionAction;
  readonly enforcedByServer: true;
  readonly hideInDockIsNotAuthorization: true;
}

export interface LoadedAppDescriptor {
  readonly appId: string;
  readonly componentName: string;
  readonly tab?: AppTab;
}

export type AppComponentLoader = () => Promise<LoadedAppDescriptor>;

export interface AppDefinition {
  readonly id: string;
  readonly tab?: AppTab;
  readonly label: string;
  readonly aliases: readonly string[];
  readonly primaryTask: string;
  readonly icon: string;
  readonly route: string;
  readonly category: AppCategory;
  readonly loader: AppComponentLoader;
  readonly minSize: AppWindowSize;
  readonly defaultSize: AppWindowSize;
  readonly preferredPresentation: AppPresentation;
  readonly allowedPresentations: readonly AppPresentation[];
  readonly instancePolicy: AppInstancePolicy;
  readonly memoryPolicy: AppMemoryPolicy;
  readonly shortcut?: string;
  readonly permission: AppPermissionDescriptor;
  readonly pinnedByDefault: boolean;
}

export interface AppAccessResolution {
  readonly allowed: boolean;
  readonly state: Extract<ObservableUiState, 'ready' | 'permission-denied'>;
  readonly reason?: string;
}

export interface AppCatalogValidationReport {
  readonly valid: boolean;
  readonly totalApps: number;
  readonly errors: readonly string[];
}
