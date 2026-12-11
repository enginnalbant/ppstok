import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../core/state/app-ui.service';
import { StockWizardService } from '../../inventory/inventory.barrel';

@Component({
  selector: 'app-sidebar-satinalma-submenus',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './sidebar-satinalma-submenus.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class SidebarSatinalmaSubmenusComponent {
  readonly ui = inject(AppUiService);
  readonly stockWizard = inject(StockWizardService);
}
