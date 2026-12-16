/**
 * Reference Catalog Vault utilities:
 * - Separates live camera-entered inventory (shown on Stock page) from the full AI/OCR/Camera Reference Catalog.
 * - Parses the packaged Aurolis catalog dataset (`aurolis-reference-catalog.json`) into indexed StokKarti guides.
 * - Merges live + Firestore vault + bundled reference records with zero duplicates.
 */
import type { StokKarti } from '../../../models';
import { canonicalSku } from '../recognition/visual-signal-parser.utils';

export interface ReferenceCatalogBundle {
  readonly version: string;
  readonly generatedAt: string;
  readonly totalRecords: number;
  readonly sources?: ReadonlyArray<{ name: string; rows: number }>;
  readonly items: ReadonlyArray<readonly [string, string, string?]>;
}

/**
 * Determines whether a stock card should be visible on the active Stock Page.
 * In `vaultOnlyLiveMode` (default ON), pre-existing/catalog-only records stay hidden in the
 * Reference Catalog DB until explicitly entered via camera scan or newly created.
 */
export function isLiveVisibleStockCard(card: StokKarti, vaultOnlyLiveMode = true): boolean {
  if (card.catalogOnly === true) return false;
  if (!vaultOnlyLiveMode) return true;
  return card.enteredViaCamera === true || Boolean(card.activatedAt);
}

/** Converts compact packaged catalog tuples into deterministic StokKarti guide entries. */
export function parseReferenceCatalogBundle(bundle: ReferenceCatalogBundle): StokKarti[] {
  if (!bundle?.items || !Array.isArray(bundle.items)) return [];
  const out: StokKarti[] = [];
  for (const row of bundle.items) {
    const code = String(row?.[0] ?? '').trim();
    const name = String(row?.[1] ?? '').trim();
    const family = row?.[2] ? String(row[2]).trim() : undefined;
    if (!code || !name) continue;
    const canon = canonicalSku(code);
    out.push({
      id: `ref_${canon}`,
      productCode: code,
      productName: name,
      unit: 'Adet',
      safetyStock: 5,
      initialQty: 0,
      category: family || undefined,
      catalogOnly: true,
    });
  }
  return out;
}

/**
 * Merges live inventory, Firestore archived/legacy records, and bundled reference catalog
 * into a single deduplicated recognition guide for AI, OCR, and Camera engines.
 * Precedence: live active card > Firestore vault card (keeps barcode/image/specs) > bundled JSON guide.
 */
export function mergeReferenceAndLiveCatalog(
  liveCards: readonly StokKarti[],
  firestoreAllCards: readonly StokKarti[],
  bundledCards: readonly StokKarti[]
): StokKarti[] {
  const byCode = new Map<string, StokKarti>();
  const putIfBetter = (card: StokKarti, priority: number): void => {
    const key = canonicalSku(card.productCode);
    if (!key) return;
    const prev = byCode.get(key);
    if (!prev) {
      byCode.set(key, card);
      return;
    }
    if (priority === 2 && !prev.barcode && card.barcode) {
      byCode.set(key, { ...prev, barcode: card.barcode, image: prev.image || card.image, specs: prev.specs || card.specs });
    }
  };
  for (const c of liveCards) putIfBetter(c, 3);
  for (const c of firestoreAllCards) {
    if (!isLiveVisibleStockCard(c, true)) putIfBetter({ ...c, catalogOnly: true }, 2);
  }
  for (const c of bundledCards) putIfBetter(c, 1);
  return [...byCode.values()];
}

/** Marks all non-live legacy Firestore stock cards as `catalogOnly: true` for clean DB vault archiving. */
export function buildVaultArchiveBatch(firestoreCards: readonly StokKarti[]): StokKarti[] {
  return firestoreCards
    .filter(c => c.catalogOnly !== true && !isLiveVisibleStockCard(c, true))
    .map(c => ({ ...c, catalogOnly: true, enteredViaCamera: false, initialQty: 0 }));
}
