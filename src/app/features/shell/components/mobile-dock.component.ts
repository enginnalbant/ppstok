import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../core/state/app-ui.service';

@Component({
  selector: 'app-mobile-dock',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './mobile-dock.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class MobileDockComponent {
  readonly ui = inject(AppUiService);
}
