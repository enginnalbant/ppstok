import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AiGraphOutboxService } from '../services/ai-graph-outbox.service';

@Component({
  selector: 'app-ai-outbox-panel',
  standalone: true,
  imports: [FormsModule, MatIconModule],
  templateUrl: './ai-outbox-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiOutboxPanelComponent implements OnInit {
  readonly svc = inject(AiGraphOutboxService);

  ngOnInit(): void {
    void this.svc.refreshOutbox();
  }

  statusTone(status: string): string {
    if (status === 'PUBLISHED') return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (status === 'DEAD_LETTER' || status === 'FAILED') return 'text-red-700 bg-red-50 border-red-200';
    return 'text-amber-800 bg-amber-50 border-amber-200';
  }
}
