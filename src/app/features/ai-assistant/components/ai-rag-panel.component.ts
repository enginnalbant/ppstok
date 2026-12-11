import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AiGatewayRagService } from '../services/ai-gateway-rag.service';

@Component({
  selector: 'app-ai-rag-panel',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './ai-rag-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiRagPanelComponent {
  readonly svc = inject(AiGatewayRagService);
  readonly searchQuery = signal<string>('5MM SAC LEVHA fiyat teslim');

  async onDocumentUpload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    let text = '';
    try {
      text = await file.text();
    } catch {
      text = `Belge: ${file.name} (${file.size} bayt)`;
    }
    this.svc.ingestDocument(file.name, file.type || 'text/plain', text.slice(0, 60000));
    input.value = '';
  }

  runSearch(): void {
    this.svc.searchDocuments(this.searchQuery(), 6);
  }

  statusTone(status: string): string {
    if (status === 'VERIFIED') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (status === 'REJECTED') return 'bg-red-50 text-red-700 border-red-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}
