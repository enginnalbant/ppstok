import { AppHeaderComponent } from './components/app-header.component';
import { AppSidebarComponent } from './components/app-sidebar.component';
import { MobileDockComponent } from './components/mobile-dock.component';
import { CustomConfirmModalComponent } from './modals/custom-confirm-modal.component';
import { PrintPreviewModalComponent } from './modals/print-preview-modal.component';

export {
  AppHeaderComponent,
  AppSidebarComponent,
  CustomConfirmModalComponent,
  MobileDockComponent,
  PrintPreviewModalComponent
};

export const SHELL_NAV_COMPONENTS = [
  AppHeaderComponent,
  AppSidebarComponent,
  MobileDockComponent
] as const;

export const SHELL_MODAL_COMPONENTS = [
  PrintPreviewModalComponent,
  CustomConfirmModalComponent
] as const;
