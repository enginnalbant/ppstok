import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SubcontractingWork } from '../../../models';

@Component({
  selector: 'app-print-fason',
  templateUrl: './print-fason.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PrintFasonComponent {
  readonly work = input.required<SubcontractingWork>();
}
