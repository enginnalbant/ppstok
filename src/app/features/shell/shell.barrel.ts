import { AppHeaderComponent } from './components/app-header.component';
import { AppSidebarComponent } from './components/app-sidebar.component';
import { HeaderActionsComponent } from './components/header-actions.component';
import { HeaderQuickBarComponent } from './components/header-quick-bar.component';
import { MobileDockComponent } from './components/mobile-dock.component';
import { SidebarOtherMenusComponent } from './components/sidebar-other-menus.component';
import { SidebarSatinalmaMenuComponent } from './components/sidebar-satinalma-menu.component';
import { SidebarSatinalmaSubmenusComponent } from './components/sidebar-satinalma-submenus.component';

export {
  MobileDockComponent,
  AppSidebarComponent,
  SidebarSatinalmaMenuComponent,
  SidebarSatinalmaSubmenusComponent,
  SidebarOtherMenusComponent,
  AppHeaderComponent,
  HeaderActionsComponent,
  HeaderQuickBarComponent
};

export const SHELL_NAV_COMPONENTS = [
  MobileDockComponent,
  AppSidebarComponent,
  SidebarSatinalmaMenuComponent,
  SidebarSatinalmaSubmenusComponent,
  SidebarOtherMenusComponent,
  AppHeaderComponent,
  HeaderActionsComponent,
  HeaderQuickBarComponent
] as const;

export * from './modals/shell-modals.barrel';
