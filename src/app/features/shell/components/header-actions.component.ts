import { ChangeDetectionStrategy, Component, HostListener, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/database/auth.service';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { CariMovementsService, CariService } from '../../cari/cari.barrel';
import { FasonService } from '../../fason/fason.barrel';
import { StockWizardService } from '../../inventory/inventory.barrel';
import { PlanningWorkspaceService } from '../../islerim/islerim.barrel';
import { LocalDbService } from '../../local-db/local-db.barrel';
import { OrderFormService } from '../../orders/orders.barrel';
import { computeShellAlertSummary, formatLiveClockParts, type ShellAlertEntry } from '../logic/shell-nav.utils';

@Component({
  selector: 'app-header-actions',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './header-actions.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class HeaderActionsComponent implements OnDestroy {
  readonly auth = inject(AuthService);
  readonly ui = inject(AppUiService);
  readonly store = inject(AppStoreService);
  readonly planning = inject(PlanningWorkspaceService);
  readonly localDb = inject(LocalDbService);
  private readonly stockWizard = inject(StockWizardService);
  private readonly orderForm = inject(OrderFormService);
  private readonly cari = inject(CariService);
  private readonly cariMovements = inject(CariMovementsService);
  private readonly fason = inject(FasonService);

  readonly now = signal<Date>(new Date());
  readonly openMenu = signal<'alerts' | 'quick' | 'profile' | null>(null);

  private readonly clockTimer = typeof window !== 'undefined'
    ? window.setInterval(() => this.now.set(new Date()), 1000)
    : null;

  constructor() {
    effect(() => {
      this.ui.activeTab();
      this.openMenu.set(null);
    });
  }

  readonly clockParts = computed(() => formatLiveClockParts(this.now()));

  readonly alertSummary = computed(() =>
    computeShellAlertSummary(
      this.store.requisitions(),
      this.store.reminders(),
      this.store.kritikStoklarList(),
      this.store.cariMovements(),
      this.ui.todayIsoDate
    )
  );

  @HostListener('window:keydown.escape')
  onEscape(): void {
    this.openMenu.set(null);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(ev: MouseEvent): void {
    const target = ev.target as HTMLElement | null;
    if (this.openMenu() && !target?.closest('[data-header-menu]')) {
      this.openMenu.set(null);
    }
  }

  ngOnDestroy(): void {
    if (this.clockTimer !== null && typeof window !== 'undefined') window.clearInterval(this.clockTimer);
  }

  toggle(menu: 'alerts' | 'quick' | 'profile'): void {
    this.openMenu.update(cur => (cur === menu ? null : menu));
  }

  openLocalDb(): void {
    this.store.ensureAllCollectionsLoaded();
    this.localDb.isLocalDbModalOpen.set(true);
    this.openMenu.set(null);
  }

  async signIn(): Promise<void> {
    this.openMenu.set(null);
    await this.auth.signInWithGoogle();
  }

  async signOut(): Promise<void> {
    this.openMenu.set(null);
    await this.auth.logOut();
  }

  openAlert(alert: ShellAlertEntry): void {
    this.openMenu.set(null);
    this.ui.activeTab.set(alert.targetTab);
  }

  openReminders(): void {
    this.openMenu.set(null);
    this.ui.activeTab.set('islerim');
    this.planning.islerimSubTab.set('planlama');
  }

  runQuickAction(action: 'order' | 'in' | 'out' | 'cari' | 'cariMove' | 'fason'): void {
    this.openMenu.set(null);
    if (action === 'order') this.orderForm.openNewOrderModal();
    else if (action === 'in') this.stockWizard.openStockWizard('Giriş');
    else if (action === 'out') this.stockWizard.openStockWizard('Çıkış');
    else if (action === 'cari') this.cari.openNewCariModal();
    else if (action === 'cariMove') this.cariMovements.openCariMovementModal();
    else this.fason.openNewSubcontractingModal();
  }
}
