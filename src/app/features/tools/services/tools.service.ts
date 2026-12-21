import { Injectable, inject, signal } from '@angular/core';
import { Db } from '../../../core/database/db.service';
import { AppStoreService } from '../../../core/state/app-store.service';
import type { Bookmark } from '../../../models';

export type ToolsSubTab = 'dashboard' | 'text' | 'translate' | 'bookmarks';

@Injectable({ providedIn: 'root' })
export class ToolsService {
  private readonly db = inject(Db);
  private readonly store = inject(AppStoreService);

  readonly toolsSubTab = signal<ToolsSubTab>('dashboard');
  readonly textInput = signal<string>('');
  readonly translateSource = signal<string>('');
  readonly translateResult = signal<string>('');
  readonly newBookmarkTitle = signal<string>('');
  readonly newBookmarkUrl = signal<string>('');

  readonly bookmarks = this.store.bookmarks;

  transformText(mode: 'upper' | 'lower' | 'trim' | 'lines'): void {
    const val = this.textInput();
    if (mode === 'upper') this.textInput.set(val.toLocaleUpperCase('tr-TR'));
    else if (mode === 'lower') this.textInput.set(val.toLocaleLowerCase('tr-TR'));
    else if (mode === 'trim') this.textInput.set(val.replace(/\s+/g, ' ').trim());
    else this.textInput.set(val.split(/\r?\n/).map(l => l.trim()).filter(Boolean).join('\n'));
  }

  async addBookmark(): Promise<void> {
    const title = this.newBookmarkTitle().trim();
    const url = this.newBookmarkUrl().trim();
    if (!title || !url) return;
    const bm: Bookmark = {
      id: `bm_${Date.now()}`,
      title,
      url: /^https?:\/\//i.test(url) ? url : `https://${url}`
    };
    await this.db.saveBookmark(bm);
    this.newBookmarkTitle.set('');
    this.newBookmarkUrl.set('');
  }

  async deleteBookmark(id: string): Promise<void> {
    await this.db.deleteBookmark(id);
  }
}
