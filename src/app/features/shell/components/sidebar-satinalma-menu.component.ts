import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { PlannedOrdersService } from '../../purchasing/purchasing.barrel';
import { SidebarSatinalmaSubmenusComponent } from './sidebar-satinalma-submenus.component';

@Component({
  selector: 'app-sidebar-satinalma-menu',
  standalone: true,
  imports: [MatIconModule, SidebarSatinalmaSubmenusComponent],
  templateUrl: './sidebar-satinalma-menu.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class SidebarSatinalmaMenuComponent {
  readonly ui = inject(AppUiService);
  readonly store = inject(AppStoreService);
  readonly planned = inject(PlannedOrdersService);

  readonly pendingRequisitionsCount = computed(() =>
    this.store.requisitions().filter(r => r.status === 'Beklemede').length
  );
}
