import { ToolsBookmarksComponent } from './components/tools-bookmarks.component';
import { ToolsDashboardComponent } from './components/tools-dashboard.component';
import { ToolsTabComponent } from './components/tools-tab.component';
import { ToolsTextComponent } from './components/tools-text.component';
import { ToolsTranslateComponent } from './components/tools-translate.component';
import { BookmarkModalComponent } from './modals/bookmark-modal.component';

export {
  BookmarkModalComponent,
  ToolsBookmarksComponent,
  ToolsDashboardComponent,
  ToolsTabComponent,
  ToolsTextComponent,
  ToolsTranslateComponent
};
export { ToolsService } from './services/tools.service';

export const TOOLS_FEATURE_COMPONENTS = [
  ToolsTabComponent,
  ToolsDashboardComponent,
  ToolsTextComponent,
  ToolsTranslateComponent,
  ToolsBookmarksComponent,
  BookmarkModalComponent
] as const;
