# AISRP Camera Recognition Upgrade

**Status:** Deterministic camera hardening, live OCR, live catalogue indexing, and two measured Port Pilates label profiles are implemented on the preview branch. Physical Android-camera validation and a true multimodal vision provider remain outstanding.

## 1. Source-data audit

The original `products_2026-12-10.xlsx` has one worksheet and 2,439 product rows. Its columns are stock code, stock name, and an unlabeled numeric value. There is **no barcode column**. The numeric third column is intentionally not assigned a stock-balance meaning until its owner confirms that meaning.

- 2,439 rows and 2,439 unique stock codes.
- No blank stock codes or product names.
- One exact raw-name duplicate group: `METAL KATLANIR BAĞLANTI KISA` (PP001377 and PP001376).
- Additional Turkish-normalized name collisions include `ZEMİN AYAĞI SEHPASI` (PP001551 / PP002610) and `PUF MİNDER BASKISIZ` (PP900310 / PP900303). Normalized-name matching is therefore not assumed unique.
- Existing live `StokKarti` records may carry an optional `barcode`. The new knowledge service rebuilds from `AppStoreService.stokKartlari()`, including barcode values where present, rather than its former nine-row sample baseline.

**Label evidence:** all four supplied PDFs show the human-readable value beneath the barcode matching the printed product code. The actual barcode symbology cannot be established reliably from these low-resolution raster PDF exports. No barcode values were invented for other catalogue entries.

## 2. Supplied label-template profiles

Two physical templates were measured from the supplied PDFs:

| Template | Physical size | Aspect ratio | OCR treatment |
|---|---:|---:|---|
| Narrow label | 90 × 25 mm | 3.6:1 | Separate crops for product name, stock code, and human-readable barcode value |
| Large label | 150 × 100 mm | 1.5:1 | Separate crops for product name, stock code, and human-readable barcode value |

The narrow template places the product name in the left region, product code in the middle region, and barcode plus human-readable digits in the right region. The large template places brand/address above, product name and class in the middle, then stock-code/barcode/year columns and weight/origin fields below. Versioned normalized field regions are stored in `recognition/label-template-profiles.ts`.

The camera UI has a template selector. Choose the matching 90 × 25 mm or 150 × 100 mm profile for field-specific image crops. `Genel OCR` uses a general central crop and does not imply that the physical template was auto-classified.

## 3. Recognition contract: no random stock selection

| Observed data | Automatic acceptance | When it cannot be proven |
|---|---|---|
| Barcode payload | Exact, unique identifier in live catalogue | Unmatched; no nearest-product fallback |
| Printed stock code | Exact, unique stock-code identifier | OCR correction is confirmation-only |
| Printed stock name | Exact, unique normalized name | Duplicate or fuzzy name stays ambiguous |
| Human-readable value under barcode | Cross-checked as a separate observed identifier | Conflict with code/name stops selection |
| Learned alias | Only after explicit verification | Pending alias asks for confirmation |

AI ranking is allowed to generate candidates; it cannot turn an unobserved or conflicting value into an automatically selected stock. Quantity, popularity, neighbouring rows, or semantic similarity never determine identity.

## 4. Live camera pipeline

1. `AisrpCameraService` owns the camera lease, stream, autofocus, frame scheduling, and barcode decoder.
2. Native `BarcodeDetector` / ZXing results are checked before catalogue resolution.
3. Multiple distinct barcodes in one native frame are rejected instead of selecting the first result.
4. Invalid EAN/UPC check digits are rejected before identity matching. Formats without a check digit are not subjected to an EAN checksum rule.
5. Exact verified code, barcode, and normalized-name identifiers are resolved from the live stock-card index.
6. Camera/barcode/QR/HID/image-barcode reads with no exact unique identifier fail closed.
7. Live OCR samples the central label at 1.5-second intervals. A normalized reading must remain stable over two consecutive samples before it is sent to the identity resolver.
8. A barcode already matched to a live stock card suppresses redundant OCR while it remains in view.
9. OCR and semantic candidates remain confirmation-only. They cannot create scan-session items automatically.
10. OCR uses a reusable Turkish/English Tesseract worker, image-quality enhancement, dedicated field crops for the supplied profiles, and its own canvas. OCR and HID capture are separated from the camera service.

The barcode value printed under the bars is parsed separately from the stock-code field, so the resolver can detect disagreement among the three observed values.

## 5. Learning and identity engines

- Exact stock code, optional barcode, and normalized product name are indexed separately.
- Turkish-aware product-name normalization is used for exact lookup, but duplicate names remain ambiguous.
- Barcode values are indexed separately from codes and names. The source spreadsheet provides no barcode values; existing live `StokKarti.barcode` values are used when present.
- Camera/OCR aliases remain pending until a user verifies them. Only verified feedback becomes a trusted identifier.
- The dedicated catalogue knowledge service now derives its records, code patterns, hybrid search index, and graph from the same live `AppStoreService` stock cards used by the camera resolver.

## 6. Multimodal AI boundary

The camera stage is now wired to the existing `AisrpMultimodalVisionService`. It receives a cropped JPEG frame together with OCR text after a stable OCR observation, or once after two consecutive frames produced no readable text. The service calls the configured `serviceBaseUrl/api/ai/vision/recognize` endpoint. If no provider URL is configured or the endpoint is unavailable, the path returns safely to local OCR and does not block barcode scanning.

The returned model observations are **not stock selections**. The service accepts only a response with `selection_authorized: false`, at least two independently observed fields (stock code, product name, barcode) with confidence of at least 0.82, and an intersection that resolves to exactly one item in the live stock catalogue. The synthetic label text then passes through the same deterministic identity resolver as OCR.

The API endpoint and provider implementation are not present in this PPSTOK repository tree. Therefore the camera-to-VLM client connection is implemented, but end-to-end model inference is not verified until an authenticated `serviceBaseUrl`, working `/api/ai/vision/recognize` endpoint, model, credentials, and retention policy are configured. Credentials must remain server-side. Without that configuration, no camera frame is uploaded to a third party.

## 7. Validation and remaining work

Validated in the repository workspace:
- TypeScript typecheck passed.
- Unit/regression tests passed: 187 tests, 0 failures.
- Architecture check passed: 0 modular size violations, 0 circular dependencies, 0 layer-boundary violations.
- Code index rebuilt and synchronisation check passed.
- Angular production build passed.

Not validated:
- Rust `cargo` checks: unavailable in the validation environment because Cargo is not installed.
- Real Android/iOS hardware, physical print quality, glare, rotation, low-light, focus distance, and multi-label scenes.
- End-to-end OCR quality on a representative image set. Synthetic label-text tests are regression checks, not a production accuracy score.
- Any stock whose barcode differs from its product code unless a corresponding live `StokKarti.barcode` is populated.
- Actual barcode symbology from the PDF source art; raster exports do not provide sufficient certainty.

Before production promotion, test the preview on a real phone against the four supplied physical labels and a labelled test set. Track false-accept, false-reject, ambiguity, and no-read rates separately. Keep automatic stock actions disabled for unverified or conflicting observations.
