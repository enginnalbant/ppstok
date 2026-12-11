import { Injectable, inject, signal } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import { Bookmark } from '../../../models';
import {
  applyTextTransform,
  callGeminiTranslateApi,
  computeTextStats,
  inferBookmarkIcon,
  normalizeBookmarkUrl,
  simulateIndustrialTranslation,
  TextStats
} from '../logic/text-transform.utils';

export type ToolsSubTab = 'dashboard' | 'text' | 'translate' | 'bookmarks';

@Injectable({ providedIn: 'root' })
export class ToolsService {
  private readonly store = inject(AppStoreService);

  readonly toolsSubTab = signal<ToolsSubTab>('dashboard');
  readonly bookmarks = this.store.bookmarks;
  readonly isBookmarkModalOpen = signal<boolean>(false);
  readonly bookmarkFormTitle = signal<string>('');
  readonly bookmarkFormUrl = signal<string>('');
  readonly bookmarkFormCategory = signal<string>('Genel');
  readonly textEditorContent = signal<string>('');
  readonly textEditorResult = signal<string>('');
  readonly translateSourceText = signal<string>('');
  readonly translateTargetText = signal<string>('');
  readonly translateSourceLang = signal<string>('tr');
  readonly translateTargetLang = signal<string>('en');
  readonly isTranslating = signal<boolean>(false);

  openNewBookmarkModal(): void {
    this.bookmarkFormTitle.set('');
    this.bookmarkFormUrl.set('');
    this.bookmarkFormCategory.set('Genel');
    this.isBookmarkModalOpen.set(true);
  }

  async saveBookmark(): Promise<void> {
    const title = this.bookmarkFormTitle().trim();
    const rawUrl = this.bookmarkFormUrl().trim();
    if (!title || !rawUrl) {
      alert('Lütfen başlık ve URL girin.');
      return;
    }

    const url = normalizeBookmarkUrl(rawUrl);
    const bookmark: Bookmark = {
      id: 'b_' + Date.now(),
      title,
      url,
      category: this.bookmarkFormCategory(),
      icon: inferBookmarkIcon(url)
    };
    await this.store.db.saveBookmark(bookmark);
    this.isBookmarkModalOpen.set(false);
  }

  async deleteBookmark(id: string): Promise<void> {
    await this.store.db.deleteBookmark(id);
  }

  transformText(mode: string): void {
    const content = this.textEditorContent();
    if (!content) return;

    if (mode === 'clear') {
      this.textEditorContent.set('');
      this.textEditorResult.set('');
      return;
    }

    this.textEditorResult.set(applyTextTransform(content, mode));
  }

  getTextStats(): TextStats {
    return computeTextStats(this.textEditorContent());
  }

  copyToClipboard(text: string): void {
    navigator.clipboard.writeText(text);
    alert('Kopyalandı!');
  }

  async translateText(): Promise<void> {
    const text = this.translateSourceText().trim();
    if (!text) return;
    this.isTranslating.set(true);

    const sourceLang = this.translateSourceLang();
    const targetLang = this.translateTargetLang();

    const systemPrompt = `You are a professional industrial supply-chain and procurement translator. Translate the following text from language code "${sourceLang}" to "${targetLang}". Translate accurately and keep the terms aligned with global industrial manufacturing, shipping, and business vocabulary. Do not output anything other than the exact translation.`;

    try {
      const responseText = await callGeminiTranslateApi(systemPrompt, text);
      this.translateTargetText.set(responseText);
    } catch (e) {
      console.error(e);
      const fallback = simulateIndustrialTranslation(text, sourceLang, targetLang);
      this.translateTargetText.set(fallback);
    } finally {
      this.isTranslating.set(false);
    }
  }
}
