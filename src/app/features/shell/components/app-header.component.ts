import { ChangeDetectionStrategy, Component, ElementRef, HostListener, ViewChild, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { InventoryDashboardService, StockWizardService } from '../../inventory/inventory.barrel';
import { PlanningWorkspaceService } from '../../islerim/islerim.barrel';
import { ToolsService } from '../../tools/tools.barrel';
import { filterShellCommands, resolveShellPageMeta, type ShellCommandItem } from '../logic/shell-nav.utils';
import { HeaderActionsComponent } from './header-actions.component';
import { HeaderQuickBarComponent } from './header-quick-bar.component';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [MatIconModule, HeaderActionsComponent, HeaderQuickBarComponent],
  templateUrl: './app-header.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class AppHeaderComponent {
  readonly ui = inject(AppUiService);
  readonly store = inject(AppStoreService);
  readonly planning = inject(PlanningWorkspaceService);
  private readonly invDash = inject(InventoryDashboardService);
  private readonly stockWizard = inject(StockWizardService);
  private readonly tools = inject(ToolsService);

  @ViewChild('globalSearchInput') searchInput?: ElementRef<HTMLInputElement>;
  readonly isSearchOpen = signal<boolean>(false);

  readonly pageMeta = computed(() =>
    resolveShellPageMeta(this.ui.activeTab(), this.planning.islerimSubTab())
  );

  readonly searchResults = computed(() =>
    filterShellCommands(
      this.ui.globalSearchQuery(),
      this.store.stokKartlari(),
      this.store.cariler(),
      this.store.siparisler()
    )
  );

  @HostListener('window:keydown', ['$event'])
  onKeydown(ev: KeyboardEvent): void {
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
      ev.preventDefault();
      this.isSearchOpen.set(true);
      this.searchInput?.nativeElement.focus();
      this.searchInput?.nativeElement.select();
    } else if (ev.key === 'Escape') {
      this.isSearchOpen.set(false);
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(ev: MouseEvent): void {
    const target = ev.target as HTMLElement | null;
    if (this.isSearchOpen() && !target?.closest('[data-header-search]')) {
      this.isSearchOpen.set(false);
    }
  }

  toggleSidebar(): void {
    if (this.ui.isMobile()) this.ui.isMobileMenuOpen.update(v => !v);
    else this.ui.isSidebarCollapsed.update(v => !v);
  }

  selectCommand(item: ShellCommandItem): void {
    this.ui.activeTab.set(item.tab);
    if (item.invSubView) this.invDash.setSubView(item.invSubView);
    if (item.tab === 'stok_sihirbazi') this.stockWizard.bulkStockWizardStep.set(1);
    if (item.tab === 'islerim' && item.subTab) this.planning.islerimSubTab.set(item.subTab as any);
    if (item.tab === 'araclar' && item.subTab) this.tools.toolsSubTab.set(item.subTab as any);
    this.ui.globalSearchQuery.set('');
    this.isSearchOpen.set(false);
  }
}
