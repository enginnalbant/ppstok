import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../core/state/app-ui.service';
import { ToolsService } from '../services/tools.service';

@Component({
  selector: 'app-tools-tab',
  standalone: true,
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ui.activeTab() === 'araclar') {
      <section class="p-4 lg:p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-lg font-bold text-slate-900">Araçlar Modülü</h2>
            <p class="text-xs text-slate-500">Metin düzenleyici, hızlı terim çevirici ve sık kullanılan yer imleri.</p>
          </div>
          <div class="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
            <button type="button" (click)="tools.toolsSubTab.set('dashboard')"
                    [class]="tools.toolsSubTab() === 'dashboard' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'"
                    class="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer">Panel</button>
            <button type="button" (click)="tools.toolsSubTab.set('text')"
                    [class]="tools.toolsSubTab() === 'text' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'"
                    class="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer">Metin</button>
            <button type="button" (click)="tools.toolsSubTab.set('translate')"
                    [class]="tools.toolsSubTab() === 'translate' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'"
                    class="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer">Çevirmen</button>
            <button type="button" (click)="tools.toolsSubTab.set('bookmarks')"
                    [class]="tools.toolsSubTab() === 'bookmarks' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'"
                    class="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer">Yer İmleri</button>
          </div>
        </div>

        @if (tools.toolsSubTab() === 'dashboard') {
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button type="button" (click)="tools.toolsSubTab.set('text')"
                    class="p-5 rounded-2xl bg-white border border-slate-200 hover:border-teal-300 text-left space-y-2 cursor-pointer transition-colors">
              <mat-icon class="text-teal-600">text_fields</mat-icon>
              <div class="text-sm font-bold text-slate-900">Metin Düzenleyici</div>
              <p class="text-xs text-slate-500">Büyük/küçük harf, boşluk ve satır temizleme araçları.</p>
            </button>
            <button type="button" (click)="tools.toolsSubTab.set('translate')"
                    class="p-5 rounded-2xl bg-white border border-slate-200 hover:border-indigo-300 text-left space-y-2 cursor-pointer transition-colors">
              <mat-icon class="text-indigo-600">translate</mat-icon>
              <div class="text-sm font-bold text-slate-900">Endüstriyel Çevirmen</div>
              <p class="text-xs text-slate-500">Teknik satınalma ve üretim metinleri çalışma alanı.</p>
            </button>
            <button type="button" (click)="tools.toolsSubTab.set('bookmarks')"
                    class="p-5 rounded-2xl bg-white border border-slate-200 hover:border-amber-300 text-left space-y-2 cursor-pointer transition-colors">
              <mat-icon class="text-amber-500">star</mat-icon>
              <div class="text-sm font-bold text-slate-900">Yer İmleri ({{ tools.bookmarks().length }})</div>
              <p class="text-xs text-slate-500">Tedarikçi portalları ve sık kullanılan bağlantılar.</p>
            </button>
          </div>
        }

        @if (tools.toolsSubTab() === 'text') {
          <div class="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
            <div class="flex flex-wrap gap-2">
              <button type="button" (click)="tools.transformText('upper')" class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50 cursor-pointer">BÜYÜK HARF</button>
              <button type="button" (click)="tools.transformText('lower')" class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50 cursor-pointer">küçük harf</button>
              <button type="button" (click)="tools.transformText('trim')" class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50 cursor-pointer">Boşluk Temizle</button>
              <button type="button" (click)="tools.transformText('lines')" class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50 cursor-pointer">Satırları Düzenle</button>
            </div>
            <textarea rows="8" [value]="tools.textInput()" (input)="tools.textInput.set($any($event.target).value)"
                      placeholder="Düzenlenecek metni buraya yapıştırın..."
                      class="w-full rounded-xl border border-slate-200 p-3 text-xs font-mono text-slate-800 focus:outline-none focus:border-teal-400"></textarea>
          </div>
        }

        @if (tools.toolsSubTab() === 'translate') {
          <div class="rounded-2xl bg-white border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <textarea rows="7" [value]="tools.translateSource()" (input)="tools.translateSource.set($any($event.target).value)"
                      placeholder="Kaynak teknik metin..."
                      class="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-800 focus:outline-none focus:border-indigo-400"></textarea>
            <textarea rows="7" [value]="tools.translateResult()" (input)="tools.translateResult.set($any($event.target).value)"
                      placeholder="Çeviri / Not alanı..."
                      class="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 focus:outline-none"></textarea>
          </div>
        }

        @if (tools.toolsSubTab() === 'bookmarks') {
          <div class="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
            <div class="flex flex-wrap gap-2">
              <input type="text" [value]="tools.newBookmarkTitle()" (input)="tools.newBookmarkTitle.set($any($event.target).value)"
                     placeholder="Başlık" class="px-3 py-2 rounded-xl border border-slate-200 text-xs flex-1 min-w-[160px]" />
              <input type="text" [value]="tools.newBookmarkUrl()" (input)="tools.newBookmarkUrl.set($any($event.target).value)"
                     placeholder="https://..." class="px-3 py-2 rounded-xl border border-slate-200 text-xs flex-1 min-w-[200px]" />
              <button type="button" (click)="tools.addBookmark()"
                      class="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer">Ekle</button>
            </div>
            <div class="divide-y divide-slate-100">
              @for (bm of tools.bookmarks(); track bm.id) {
                <div class="py-2.5 flex items-center justify-between gap-2">
                  <a [href]="bm.url" target="_blank" rel="noopener noreferrer" class="text-xs font-semibold text-teal-700 hover:underline truncate">{{ bm.title }}</a>
                  <button type="button" (click)="tools.deleteBookmark(bm.id)" class="text-xs text-rose-600 hover:underline cursor-pointer">Sil</button>
                </div>
              } @empty {
                <div class="py-6 text-center text-xs text-slate-400">Henüz kayıtlı yer imi yok.</div>
              }
            </div>
          </div>
        }
      </section>
    }
  `
})
export class ToolsTabComponent {
  readonly ui = inject(AppUiService);
  readonly tools = inject(ToolsService);
}
