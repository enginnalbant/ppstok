/** Phase 9: Recognition Feedback & Continuous Learning Engine (immediate knowledge vs gated model releases). */
import { canonicalizeCode } from '../ingestion/catalog-ingest.utils';

export type FeedbackKind = 'confirm_match' | 'ocr_correction' | 'new_alias' | 'new_identifier' | 'reject_ai';
export type FeedbackState = 'pending_review' | 'approved' | 'rejected';

export interface CatalogFeedbackEntry {
  readonly feedbackId: string;
  readonly kind: FeedbackKind;
  readonly rawInput: string;
  readonly selectedCode: string | null;
  readonly modelVersion: string;
  readonly reason: string;
  readonly state: FeedbackState;
  readonly createdAt: number;
}

export interface ModelReleaseGate {
  readonly modelVersion: string;
  readonly datasetSize: number;
  readonly top1Accuracy: number;
  readonly falsePositiveRate: number;
  readonly approved: boolean;
}

export class CatalogFeedbackLearningEngine {
  private readonly entries: CatalogFeedbackEntry[] = [];
  private readonly approvedAliases = new Map<string, string>();

  record(entry: Omit<CatalogFeedbackEntry, 'feedbackId' | 'state' | 'createdAt'>): CatalogFeedbackEntry {
    const rec: CatalogFeedbackEntry = {
      ...entry,
      feedbackId: `fb-${this.entries.length + 1}`,
      state: 'pending_review',
      createdAt: Date.now(),
    };
    this.entries.push(rec);
    return rec;
  }

  /** Immediate knowledge learning: only approved corrections update lookup aliases. */
  approve(feedbackId: string): boolean {
    const idx = this.entries.findIndex((e) => e.feedbackId === feedbackId);
    if (idx < 0) return false;
    const item = this.entries[idx];
    this.entries[idx] = { ...item, state: 'approved' };
    if (item.selectedCode && (item.kind === 'new_alias' || item.kind === 'ocr_correction' || item.kind === 'new_identifier')) {
      this.approvedAliases.set(canonicalizeCode(item.rawInput), canonicalizeCode(item.selectedCode));
    }
    return true;
  }

  lookupApprovedAlias(rawInput: string): string | null {
    return this.approvedAliases.get(canonicalizeCode(rawInput)) ?? null;
  }

  /** Gated model release: never auto-retrains per scan; requires evaluation thresholds. */
  evaluateReleaseGate(modelVersion: string, top1Accuracy: number, falsePositiveRate: number): ModelReleaseGate {
    const datasetSize = this.entries.filter((e) => e.state === 'approved').length;
    const approved = datasetSize >= 10 && top1Accuracy >= 0.9 && falsePositiveRate <= 0.01;
    return { modelVersion, datasetSize, top1Accuracy, falsePositiveRate, approved };
  }

  listFeedback(): readonly CatalogFeedbackEntry[] {
    return this.entries;
  }
}
