import { ToolsTabComponent } from './components/tools-tab.component';
import { ToolsService, type ToolsSubTab } from './services/tools.service';

export { ToolsService, ToolsTabComponent };
export type { ToolsSubTab };

export const TOOLS_FEATURE_COMPONENTS = [ToolsTabComponent] as const;
