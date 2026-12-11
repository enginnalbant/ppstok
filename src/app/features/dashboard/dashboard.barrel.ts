import { DashboardChartsComponent } from './components/dashboard-charts.component';
import { DashboardKpiStripComponent } from './components/dashboard-kpi-strip.component';
import { DashboardOverdueBannerComponent } from './components/dashboard-overdue-banner.component';
import { DashboardShortcutsComponent } from './components/dashboard-shortcuts.component';
import { DashboardTabComponent } from './components/dashboard-tab.component';
import { DashboardTablesComponent } from './components/dashboard-tables.component';
import { DashboardDetailModalComponent } from './modals/dashboard-detail-modal.component';
import { DashboardDetailPerformanceComponent } from './modals/dashboard-detail-performance.component';

export {
  DashboardTabComponent,
  DashboardOverdueBannerComponent,
  DashboardKpiStripComponent,
  DashboardShortcutsComponent,
  DashboardChartsComponent,
  DashboardTablesComponent,
  DashboardDetailModalComponent,
  DashboardDetailPerformanceComponent
};

export { DashboardService } from './services/dashboard.service';
export type { DashboardDetailType, DashboardStreamTab } from './services/dashboard.service';

export const DASHBOARD_FEATURE_COMPONENTS = [
  DashboardTabComponent,
  DashboardOverdueBannerComponent,
  DashboardKpiStripComponent,
  DashboardShortcutsComponent,
  DashboardChartsComponent,
  DashboardTablesComponent,
  DashboardDetailModalComponent,
  DashboardDetailPerformanceComponent
] as const;
