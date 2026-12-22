import { AppHeaderComponent } from './components/app-header.component';
import { AppSidebarComponent } from './components/app-sidebar.component';
import { GlassSurfaceComponent } from './components/glass-surface.component';
import { MobileDockComponent } from './components/mobile-dock.component';
import { WorkspaceOverlayComponent } from './components/workspace-overlay.component';
import { WorkspaceShellComponent } from './components/workspace-shell.component';
import { GlassCatalogPreviewComponent } from './liquid-glass/glass-catalog-preview.component';
import { CustomConfirmModalComponent } from './modals/custom-confirm-modal.component';
import { PrintPreviewModalComponent } from './modals/print-preview-modal.component';
import { WorkspacePlatformService } from './services/workspace-platform.service';

export {
  AppHeaderComponent,
  AppSidebarComponent,
  CustomConfirmModalComponent,
  GlassCatalogPreviewComponent,
  GlassSurfaceComponent,
  MobileDockComponent,
  PrintPreviewModalComponent,
  WorkspaceOverlayComponent,
  WorkspacePlatformService,
  WorkspaceShellComponent
};

export const SHELL_NAV_COMPONENTS = [
  AppHeaderComponent,
  AppSidebarComponent,
  MobileDockComponent,
  WorkspaceShellComponent,
  GlassCatalogPreviewComponent
] as const;

export const SHELL_MODAL_COMPONENTS = [
  PrintPreviewModalComponent,
  CustomConfirmModalComponent
] as const;

export const SHELL_WORKSPACE_PRIMITIVES = [
  GlassSurfaceComponent,
  WorkspaceOverlayComponent
] as const;
