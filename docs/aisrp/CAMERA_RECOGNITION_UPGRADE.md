# AISRP Camera Recognition Upgrade

**Status:** Deterministic camera hardening and live OCR path implemented on the feature branch. Physical-device validation, the supplied label-template profile, and a real multimodal vision provider remain pending external inputs.

## 1. Identity data audit

The repository snapshot `docs/aisrp/catalog/catalog-snapshot.json` identifies its source as `products_2026-12-10.xlsx` and contains:

- 2,439 records and 2,439 unique stock codes.
- No empty stock codes or stock names.
- Two duplicated normalized stock names: `METAL KATLANIR BAĞLANTI KISA` and `ZEMİN AYAĞI SEHPASI`.
- No barcode property in the snapshot records.

The live application catalogue is `AppStoreService.stokKartlari()`. Its `StokKarti` model has `productCode`, `productName`, and optional `barcode`. The camera identity index is built from this live catalogue, not from the nine-row demonstration baseline in `AisrpCatalogKnowledgeService`.

**Data rule:** stock code, stock name, and barcode are separate identity observations. Stock name is not assumed unique. Conflicting observations must produce an ambiguity result.

## 2. Recognition contract

| Observed signal | Automatic acceptance | Fallback |
|---|---|---|
| Barcode / QR payload | Exact, unique, verified catalogue identifier only | Unmatched; never semantic-pick a stock |
| Stock code read by OCR | Exact, unique verified code | OCR suggestions require confirmation |
| Stock name read by OCR | Exact, unique normalized name | AI-ranked suggestions require confirmation |
| Learned alias | Only after verification/promotion | Pending alias is a confirmation-only candidate |

No stock quantity, popularity, or nearby catalogue row may influence identity. A barcode absent from the catalogue is not a product suggestion query.

## 3. Edge camera pipeline

1. Camera lease and continuous autofocus remain owned by `AisrpCameraService`.
2. Native `BarcodeDetector` / ZXing decodes the central reticle region.
3. A frame with more than one distinct native barcode is rejected instead of selecting the first result.
4. Invalid EAN/UPC/GTIN checksum results are rejected before identity lookup.
5. Exact barcode, stock-code, and stock-name identifiers are resolved against the live indexed catalogue.
6. If no exact barcode/code match is found, camera barcode/QR/HID events fail closed.
7. Live OCR samples the central label image every 1.5 seconds, uses two consecutive stable observations, and reuses a Tesseract worker.
8. A continuously visible barcode that already resolved to a catalogue item suppresses redundant OCR while that barcode remains in view.
9. OCR fuzzy/semantic results are displayed as confirmation-only candidates. They do not create scan-session items automatically.
10. The scan session and stock movement engine remain downstream of the verified/confirmed resolution state.

The OCR capture uses its own canvas to avoid racing the live barcode decoder's frame canvas.

## 4. Catalog learning and feedback

At runtime, the identifier registry now includes the exact normalized stock name as an `ALIAS` identifier in addition to product code, barcode, SKU, and MPN. Names are indexed with Turkish-aware normalization. Duplicate names resolve to multiple candidates and therefore remain ambiguous.

Camera/OCR-derived aliases stay pending until a user verifies them. Only verified feedback is promoted into the exact identifier registry. AI suggestions, typo corrections, and inferred relationships do not become trusted identifiers by themselves.

## 5. Multimodal vision boundary

The live path now performs on-device OCR and then passes the recognized text through catalogue identity resolution and the existing bounded candidate ranker. This is an OCR-plus-catalogue pipeline; it is **not** a general-purpose vision-language model interpreting raw camera frames.

A true multimodal model must be added behind a server-side provider boundary. The browser should send a sampled, cropped label frame to an authenticated same-origin API; the server should hold provider credentials, redact/limit images, and return structured observations with field-level confidence and bounding boxes. The model may identify regions and propose code/name/barcode text, but it must never select a stock outside the catalogue or bypass deterministic checks. Provider choice, API credentials, data-retention policy, and network endpoint are not configured in this repository, so no external model is silently called and no camera frames are uploaded to a third party.

## 6. Label-template profile

A versioned label profile should be created from the actual PDF, recording page size, label dimensions, margins, rotation, field bounding boxes, barcode symbology/quiet zone, text hierarchy, and alternate print variants. The vision pipeline can then use the profile to crop expected code, name, and barcode regions and cross-check them.

The requested label PDF was not present in the accessible conversation files during this implementation. Exact design, layout, coordinates, fonts, and barcode placement have therefore **not** been learned or hard-coded. Do not invent a template from an example label.

## 7. Validation still required

- Run the new camera identity tests and the repository's full typecheck, unit tests, architecture checks, Rust checks, and production build.
- Validate on a physical Android phone with the real printed labels, different distances, rotations, glare, blur, low light, and more than one label in frame.
- Import/verify the live barcode values. The 2026-12-10 snapshot contains no barcode column.
- Attach the exact label PDF and build the measured template profile from its pages.
- Configure and security-review a multimodal provider before enabling raw-frame model inference.
- Compare false-accept, false-reject, ambiguous, and no-read rates using a representative, labelled test set. Do not report OCR accuracy from synthetic examples as production accuracy.
