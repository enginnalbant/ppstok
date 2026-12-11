import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../core/state/app-ui.service';

@Component({
  selector: 'app-custom-confirm-modal',
  imports: [MatIconModule],
  templateUrl: './custom-confirm-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CustomConfirmModalComponent {
  readonly ui = inject(AppUiService);
}
