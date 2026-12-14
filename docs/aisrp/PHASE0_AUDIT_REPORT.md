# Phase 0 Audit Report — Existing Barcode, Scanner, OCR & Inventory Lookup Stack

**Repository:** `enginnalbant/ppstok` (Aurolis / PPStok)  
**Audit Date:** 2026-12-14  
**Scope:** Pre-AISRP baseline audit of camera capture, barcode decoding, OCR/label extraction, product lookup, scan session behavior, and UI/service callers.

---

## 1. Executive Summary

An evidence-based inspection of the existing barcode, camera, OCR, and stock lookup subsystem across `src/app/features/inventory/` and `src/app/features/purchasing/` identified **five structural root-cause families** that block high-reliability industrial warehouse scanning:

| # | Root Cause Family | Severity | Primary Evidence |
|---|---|---|---|
| **RC-1** | Duplicate scanner rendering & fragmented camera initialization paths | **Critical** | `barcode-scanner.service.ts:29-175`, `requisition-modal-left.component.ts:3,23-65`, `barcode-image-reader.utils.ts:66-81` |
| **RC-2** | Stale recognition state, fixed `cooldownMs = 1500`, and no Presence State Machine or monotonic sequence guard | **Critical** | `barcode-scanner.service.ts:34-35,41,96-106,165-175`, `wizard-barcode-scanner.component.ts:28-43`, `requisition-modal-left.component.ts:41-44,67-75` |
| **RC-3** | ZXing-only decoding (no native `BarcodeDetector`), missing 2D/GS1 industrial symbologies, and zero Mod-10 check-digit validation | **High** | `barcode-scanner.service.ts:24-27,50-55`, `barcode-engine.utils.ts:37-70`, `barcode-label-ocr.utils.ts:26,29-31` |
| **RC-4** | Unbounded dual-pass OCR triggered even on valid barcode scans, main-thread destructive binarization, and no image quality gating | **High** | `wizard-barcode-scanner.component.ts:28-43`, `stock-movement-wizard.service.ts:123-126`, `barcode-image-reader.utils.ts:14-64,83-150` |
| **RC-5** | Linear `O(N)` / `O(C × N)` `.find()` lookups on a single-barcode `StokKarti` model with no multi-layer index, alias registry, or Knowledge Graph | **High** | `requisition-modal-left.component.ts:68`, `barcode-engine.utils.ts:83-127`, `barcode-label-ocr.utils.ts:71-150`, `wizard-step-products.component.ts:35-57`, `inventory.models.ts:3-32` |

All eight audited source files and their downstream callers are mapped in Section 7 so AISRP migration preserves full backward compatibility for existing UI surfaces and unit tests.

---

## 2. Audited Source Inventory

| File | Total Lines | Role in Current Stack |
|---|---|---|
| `src/app/features/inventory/services/barcode-scanner.service.ts` | 204 | Root-scoped camera lifecycle, ZXing continuous loop, torch/device control, photo/frame OCR bridge |
| `src/app/features/inventory/modals/wizard-barcode-scanner.component.ts` | 106 | Movement wizard scanner UI controller (camera start/stop, auto-OCR fallback, manual input, quick-add) |
| `src/app/features/inventory/modals/wizard-barcode-scanner.component.html` | 148 | Dual-zone reticle viewfinder (`<video #scannerVideo>`), toolbar, feedback banners, quick-add form |
| `src/app/features/inventory/components/workspace/inv-barcode-panel.component.ts` | 126 | Workspace barcode lookup, label photo upload, quick-add card creation, SVG barcode preview |
| `src/app/features/purchasing/modals/requisition-modal-left.component.ts` | 81 | Independent purchasing modal camera scanner bypassing `BarcodeScannerService` |
| `src/app/features/inventory/engines/barcode-engine.utils.ts` | 164 | InvenTree short (`INV-PA-...`) & JSON payload decoder, linear entity resolver, pseudo-SVG bar generator |
| `src/app/features/inventory/engines/barcode-image-reader.utils.ts` | 151 | Singleton `tesseract.js` (`eng`) worker, hard-threshold canvas preprocessing, dual-crop OCR + ZXing image decode |
| `src/app/features/inventory/engines/barcode-label-ocr.utils.ts` | 159 | Regex candidate extractor, product-code-first fuzzy matcher, barcode fallback matcher |

Supporting caller files inspected for dependency verification:
- `src/app/features/inventory/services/stock-movement-wizard.service.ts` (212 lines)
- `src/app/features/inventory/services/inventory-engine.service.ts` (188 lines)
- `src/app/features/inventory/modals/wizard-step-products.component.ts` (106 lines) & `.html` (122 lines)
- `src/app/features/inventory/modals/stok-hareketi-modal.component.ts` (90 lines)
- `src/app/features/inventory/components/workspace/inv-barcode-panel.component.html` (89 lines)
- `src/app/features/inventory/components/workspace/inv-stock-view.component.ts` (111 lines)
- `src/app/features/inventory/components/workspace/inv-product-inspector.component.ts` (74 lines)
- `src/app/features/purchasing/modals/requisition-modal-left.component.html` (104 lines) & `requisition-modal.component.ts` (15 lines)
- `src/app/models/inventory.models.ts` (133 lines)

---

## 3. Root Cause 1: Duplicate Scanner Rendering & Multiple Camera Initialization Paths

### 3.1 Concrete Findings
1. **Three independent `BrowserMultiFormatReader` instantiation sites exist:**
   - **Path A (Inventory Singleton):** `BarcodeScannerService.createReader()` (`src/app/features/inventory/services/barcode-scanner.service.ts:50-55`) configures `POSSIBLE_FORMATS` and `TRY_HARDER: true` and manages `this.videoElement`, `this.reader`, and `this.controls` (`L31-33`) for `WizardBarcodeScannerComponent` (`src/app/features/inventory/modals/wizard-barcode-scanner.component.ts:22-26`).
   - **Path B (Purchasing Modal Bypass):** `RequisitionModalLeftComponent` (`src/app/features/purchasing/modals/requisition-modal-left.component.ts:3,37-45`) does **not** inject `BarcodeScannerService`. Instead, it imports `BrowserMultiFormatReader` directly (`L3`), renders its own `<video #readerVideo>` element (`src/app/features/purchasing/modals/requisition-modal-left.component.html:27`), and constructs an unconfigured `new BrowserMultiFormatReader()` (`L37`) with `{ video: { facingMode: { ideal: 'environment' } } }` (`L39`).
   - **Path C (Ad-hoc Image Reader Fallback):** `decodeBarcodeFromDataUrl()` (`src/app/features/inventory/engines/barcode-image-reader.utils.ts:66-81`) dynamically imports `@zxing/browser` and instantiates a third `new ReaderCtor()` (`L73-74`) with no format hints whenever `reader` is `null` (which is always true when `InvBarcodePanelComponent.onPhotoSelected()` at `inv-barcode-panel.component.ts:64` calls `scanner.readLabelImageFile(file)` before any live camera session has run).
2. **Unsafe timer-based DOM race in `RequisitionModalLeftComponent`:**
   - `startScanner()` (`requisition-modal-left.component.ts:23-28`) toggles `isScannerVisible.set(true)` (`L26`) and schedules `setTimeout(() => void this.initCamera(), 50)` (`L27`) hoping Angular has rendered `#readerVideo` within 50ms. If the user closes or destroys the modal within that 50ms window, `initCamera()` still executes and can acquire an orphaned `MediaStream` track.
   - `RequisitionModalLeftComponent` also omits `window.isSecureContext` validation, camera device switching, torch support, and structured error classification (`permission_denied` / `in_use` / `not_found`) that `BarcodeScannerService` implements at `barcode-scanner.service.ts:72-81,186-202`.
3. **No global camera hardware lease arbitration:**
   - Because `RequisitionModalComponent` is mounted at root level (`src/app/app.html:103`) alongside inventory modals, there is no `CameraLeaseManager` preventing two components from calling `getUserMedia` simultaneously. On mobile/desktop hardware with exclusive camera locks, opening a second scanner causes `NotReadableError` / `TrackStartError`.
4. **Shared singleton signal bleed across unrelated views:**
   - `BarcodeScannerService` is `providedIn: 'root'` (`barcode-scanner.service.ts:29`). Both `WizardBarcodeScannerComponent` (`wizard-barcode-scanner.component.html:19,41,44`) and `InvBarcodePanelComponent` (`inv-barcode-panel.component.html:13`) bind directly to the same global `scanner.isReadingLabel()` signal (`barcode-scanner.service.ts:39`). Triggering photo OCR in one component mutates button states and `lastLabelReading` (`L48`) in the other.

### 3.2 Required AISRP Remediation
- Route all camera acquisition through a single `CameraLeaseManager` (`src/app/core/aisrp/capture/camera-controller.utils.ts`) guaranteeing at most one active `MediaStream` owner at any time, with deterministic revocation on transfer and `requestVideoFrameCallback` scheduling.
- Converge `WizardBarcodeScannerComponent`, `InvBarcodePanelComponent`, and `RequisitionModalLeftComponent` onto the shared AISRP capture and session service while preserving each component's public inputs/outputs.

---

## 4. Root Cause 2: Stale Recognition State, Fixed `cooldownMs = 1500` & Missing Presence State Machine

### 4.1 Concrete Findings
1. **Naive wall-clock cooldown instead of presence tracking:**
   - `BarcodeScannerService` stores `private lastCode = ''` (`L34`), `private lastTimeMs = 0` (`L35`), and `readonly cooldownMs = signal<number>(1500)` (`L41`).
   - Inside the decode callback (`barcode-scanner.service.ts:96-106`):
     ```ts
     const now = Date.now();
     if (text === this.lastCode && now - this.lastTimeMs < this.cooldownMs()) return;
     this.lastCode = text;
     this.lastTimeMs = now;
     onDecoded(text);
     ```
   - **Failure Mode A (Phantom quantity inflation):** Holding one product steady in front of the camera for 3.2 seconds causes 3 separate emissions (`t=0s`, `t=1.5s`, `t=3.0s`). Each emission flows into `StockMovementWizardService.handleLabelReading()` (`stock-movement-wizard.service.ts:143`) -> `addOrIncrementProduct(res.part, 1)`, silently inflating receipt quantity from `1` to `3` without the operator removing the barcode!
   - **Failure Mode B (Dropped rapid legitimate re-scans):** In fast warehouse intake, scanning two identical boxes 900ms apart drops the second box silently because `now - lastTimeMs < 1500` cannot distinguish "same stationary box" from "box removed and second box presented".
2. **Stale cross-session state retained across `stop()`:**
   - `BarcodeScannerService.stop()` (`barcode-scanner.service.ts:165-175`) clears `this.controls`, stops `MediaStreamTrack`s, and resets `isActive`/`isInitializing`/`torchEnabled`, but **never resets `this.lastCode`, `this.lastTimeMs`, or `this.lastLabelReading`**. Stopping and restarting a scan session within 1500ms drops the first barcode if it matches the previous session's `lastCode`.
3. **Unordered async race condition (no monotonic `sequence` or `eventId` idempotency):**
   - `WizardBarcodeScannerComponent.onLiveBarcodeDecoded(barcode)` (`wizard-barcode-scanner.component.ts:28-43`) invokes `await this.scanner.captureAndReadLabel(barcode)` (`L33`). There is no `sessionId`, no monotonic `sequence` counter, and no cancellation token.
   - If the operator stops the camera (`L71-73`), switches wizard steps (`stock-movement-wizard.service.ts:85-89`), closes the modal (`L83`), or manually submits another barcode while OCR is still awaiting `worker.recognize(...)`, the late-resolving promise still calls `this.wizard.handleLabelReading(...)` (`L35-39`), mutating `selectedItems`, `scanCount`, `lastScannedPart`, and `pendingMissingScan` with stale data!
4. **Zero debounce/suppression in `RequisitionModalLeftComponent`:**
   - `requisition-modal-left.component.ts:41-44,67-75` has neither cooldown nor presence detection. When `stock` is unmatched (`L72-74`), `stopScanner()` is NOT called, so every decoded frame overwrites `this.reqs.requisitionForm.patchValue({ productName: decodedText })` repeatedly while the user attempts to edit the form.
5. **No HID keyboard-wedge burst detection & `Enter` key conflict:**
   - USB/Bluetooth barcode guns emulate rapid keystrokes followed by `Enter`. Currently, `WizardBarcodeScannerComponent` (`wizard-barcode-scanner.component.html:139`) and `InvBarcodePanelComponent` (`inv-barcode-panel.component.html:18`) require manual focus on a text `<input>`. Meanwhile, `StokHareketiModalComponent.onKeydown` (`stok-hareketi-modal.component.ts:32-48`) intercepts `document:keydown` `Enter` outside inputs to advance the wizard step (`L40-47`), which hijacks HID scanner terminators whenever the input loses focus.

### 4.2 Required AISRP Remediation
- Replace wall-clock `cooldownMs = 1500` with a 3-phase **Presence State Machine** (`ABSENT -> PRESENT_EMITTED -> REARMING -> ABSENT`) requiring consecutive absent frames before re-arming the same barcode signature, paired with explicit `DuplicatePolicy` (`quantity_accumulation` | `unique_product` | `serialized_item`).
- Attach immutable `(sessionId, sequence, eventId)` metadata to every `RecognitionEvent`, rejecting any out-of-order (`sequence <= lastSequence`) or duplicate (`eventId` already processed) event before state mutation.
- Add `HidScannerBuffer` (`<60ms` inter-keystroke burst detection) to cleanly separate hardware wedge scans from human typing and modal navigation shortcuts.

---

## 5. Root Cause 3: Missing Native `BarcodeDetector`, Missing 2D/GS1 Symbologies & No Mod-10 Checksum Rejection

### 5.1 Concrete Findings
1. **Pure-JS ZXing only (no native hardware/OS acceleration):**
   - `BarcodeScannerService` (`barcode-scanner.service.ts:2-3,50-55`) unconditionally runs `@zxing/browser` (`^0.2.1`) + `@zxing/library` (`^0.23.0`) on a fixed timer (`delayBetweenScanAttempts: 250, delayBetweenScanSuccess: 350`, `L54`) with `TRY_HARDER: true` (`L53`).
   - It never checks for `window.BarcodeDetector` (Chromium/Android/macOS hardware-accelerated decoder), forfeiting sub-15ms decode latency and lower battery/CPU consumption on supported devices.
2. **Missing industrial 2D and supply-chain symbologies:**
   - `SUPPORTED_FORMATS` (`barcode-scanner.service.ts:24-27`) is limited to 8 formats:
     `EAN_13`, `EAN_8`, `UPC_A`, `UPC_E`, `CODE_128`, `CODE_39`, `QR_CODE`, `ITF`.
   - **Omitted industrial formats:** `DATA_MATRIX`, `GS1_DATAMATRIX`, `PDF_417`, `AZTEC`, `GS1_128`, `ITF_14`. Industrial bearings, fasteners, electronics, and medical/automotive spare parts routinely use DataMatrix (direct part marking) and GS1-128 / GS1 Digital Link labels carrying GTIN + lot/batch + expiry + serial number.
3. **No GS1 Application Identifier (AI) or QR Intelligence layer:**
   - `decodeBarcode()` (`src/app/features/inventory/engines/barcode-engine.utils.ts:37-70`) recognizes only:
     - InvenTree short prefix `INV-(PA|SL|SI|SP|PO)-<ID>` (`L42-53`)
     - Simple JSON object keys (`part`, `stocklocation`, `stockitem`, `supplierpart`, `purchaseorder`) (`L56-67`)
     - Everything else falls through to `{ format: 'external', entityType: 'UNKNOWN', entityId: raw }` (`L69`).
   - There is no parser for GS1-128 (`(01)...(10)...(17)...(21)...` or FNC1-delimited), GS1 DataMatrix, or GS1 Digital Link URLs (`https://id.gs1.org/01/.../10/.../21/...`).
   - There is no QR payload classifier or security guardrail enforcing `allowAutoNavigate: false` for URL payloads.
4. **Zero Mod-10 check-digit validation (false reads accepted as valid barcodes):**
   - Neither `barcode-engine.utils.ts`, `barcode-scanner.service.ts`, nor `barcode-label-ocr.utils.ts` validates GTIN/EAN-8/EAN-13/UPC-A/ITF-14 Mod-10 check digits.
   - `barcode-label-ocr.utils.ts:26` defines `NUMERIC_BARCODE_RE = /\b\d{8,14}\b/g`, treating any 8-to-14-digit OCR substring (dates like `20261214`, phone numbers, invoice numbers, or misread EANs with corrupted digits) as a valid barcode candidate (`L49,118-121`).
5. **Destructive loose normalization & non-standard SVG barcode rendering:**
   - `normCompact` (`barcode-label-ocr.utils.ts:29`) strips all `-`, `_`, `.`, `/` separators; `normLoose` (`L30-31`) conflates `o/ö->0`, `i/l/ı/|->1`, `s->5`, `b->8` globally on every candidate. While guarded by `fuzzyHits.length === 1` (`L92`), an OCR corruption on an unseen code can still falsely match a single unrelated catalog item whose compacted/loose form collides.
   - `generateBarcodeSvgBars()` (`barcode-engine.utils.ts:146-163`) derives bar widths from `charCodeAt(i)` bit shifts (`L154-159`), which renders a decorative barcode illustration rather than a scannable Code 128 / EAN-13 symbol.

### 5.2 Required AISRP Remediation
- Implement a unified `decoder-adapter.utils.ts` using native `BarcodeDetector` when available and `@zxing/browser` (all 11+ formats including `DATA_MATRIX`, `PDF_417`, `AZTEC`) as fallback—never running both redundantly on the same frame.
- Implement strict GS1 Mod-10 checksum verification (`validateGtinCheckDigit`) rejecting corrupted EAN/UPC/GTIN/ITF-14 payloads immediately as `invalid_input`, while preserving significant leading zeros and original `rawValue`.
- Add `gs1-parser.utils.ts` (AI `01`, `10`, `11`, `17`, `21`, `30`/`37`) and `qr-intelligence.utils.ts` with mandatory `allowAutoNavigate: false`.

---

## 6. Root Cause 4: Synchronous/Unbounded OCR Triggers & Lack of Selective Enhancement / Quality Gating

### 6.1 Concrete Findings
1. **Valid EAN/UPC barcode scans unnecessarily trigger full OCR:**
   - In `WizardBarcodeScannerComponent.onLiveBarcodeDecoded(barcode)` (`wizard-barcode-scanner.component.ts:28-43`):
     ```ts
     if (this.wizard.isDirectProductCodeMatch(barcode)) { ... return; }
     const frameRead = await this.scanner.captureAndReadLabel(barcode);
     ```
   - `StockMovementWizardService.isDirectProductCodeMatch()` (`stock-movement-wizard.service.ts:123-126`) returns `res.matched && res.matchedBy !== 'barcode'`.
   - Therefore, whenever a live camera decodes a legitimate EAN-13/UPC-A barcode that matches `part.barcode` (`matchedBy === 'barcode'`), `isDirectProductCodeMatch()` returns **`false`**, forcing `captureAndReadLabel(barcode)` (`L33`) to launch a heavy multi-second Tesseract.js OCR pipeline on every single barcode scan!
2. **Unconditional double OCR pass per single capture:**
   - Both `readLabelFromVideoFrame()` (`barcode-image-reader.utils.ts:97-105`) and `readLabelFromImageFile()` (`L134-142`) call `worker.recognize(...)` **twice** (`codeCanvas`/`topCanvas` AND `fullCanvas`) inside `Promise.all` against the **same single** `tesseract.js` worker (`ocrWorkerPromise`, `L14-30`). Because a single Tesseract worker serializes jobs internally, the second call queues behind the first, doubling CPU/WASM latency (typically 1.5s–4s+ per label) with no abort controller or timeout.
   - The worker is hardcoded to `'eng'` (`L22`), degrading recognition of Turkish industrial labels (`Ürün Kodu`, `BMB BŞL VİDA`, `Çelik`, `Paslanmaz`, `Adet`, `İ`/`Ş`/`Ğ`/`Ö`/`Ü`/`Ç`).
3. **Destructive main-thread preprocessing without image quality assessment:**
   - `buildPreprocessedCanvas()` (`barcode-image-reader.utils.ts:32-64`) executes a synchronous pixel-by-pixel loop on the UI thread (`L53-62`, up to `1600 × 1200 = 1.92M` pixels × 2 canvases = `3.84M` pixel iterations per capture), applying hard static luminance thresholds (`lum > 152 ? 255 : lum < 95 ? 0`, `L57`).
   - There is no blur detection (Laplacian gradient variance), brightness check, or contrast evaluation (`ImageQualityReport`) prior to OCR. Under dim warehouse lighting or glare, hard static thresholding destroys thin barcode bars and fine industrial part markings—and `readLabelFromVideoFrame` (`L104`) passes `fullCanvas.toDataURL('image/png')` (the already-thresholded canvas!) to ZXing for barcode decoding.
4. **Flat regex OCR extraction vs structured industrial label understanding:**
   - `barcode-label-ocr.utils.ts:23-69` extracts only `codes[]`, `barcodes[]`, and a single heuristic line for `detectedName`. It does not parse structured attributes (MPN, model like `6204-2RS` or `3WL2112-4AS32-1AA0`, dimensions like `M8x30` or `20 x 47 x 14 mm`, material `Çelik`/`A2`/`304`, surface `ZN`/`Galvaniz`, unit, packaging quantity, batch/serial/dates, or Turkish industrial abbreviations such as `BMB BŞL VİDA M8X30 ZN`) and attaches no per-field confidence, method, or `validationStatus`.

### 6.2 Required AISRP Remediation
- Short-circuit immediately when an exact verified barcode/GTIN matches (`aiUsed: false`, zero OCR triggered).
- Gate OCR and selective image enhancement behind `analyzeImageQuality()` (`src/app/core/aisrp/vision/image-quality.utils.ts`), invoking `enhanceImageDataForDecode()` **only** when initial decode fails or image quality indicates low contrast.
- Replace ad-hoc flat regexes with `understandProductLabel()` (`src/app/core/aisrp/recognition/label-understanding.utils.ts`) producing typed `ExtractedLabelField[]` with `originalText`, `normalizedValue`, `confidence`, `method`, and `validationStatus: 'pending'`.

---

## 7. Root Cause 5: Single-Identifier Linear Lookup Bottlenecks vs Multi-Layer Indexing & Identifier Registry

### 7.1 Concrete Findings
1. **Repeated `O(N)` and `O(C × N)` linear array scans across every lookup surface:**
   - `RequisitionModalLeftComponent.onScanSuccess()` (`requisition-modal-left.component.ts:68`):
     `this.store.stokKartlari().find(s => s.barcode === decodedText || s.productCode === decodedText)` — strictly case-sensitive, ignores `sku`, `mpn`, `archived`, InvenTree `INV-PA-*` codes, and aliases.
   - `resolveScannedBarcode()` (`barcode-engine.utils.ts:72-144`): performs up to four separate linear `.find()` scans over `locations` (`L83`), `stockItems` (`L98`), `parts` by `productCode`/`sku` (`L112`), and `parts` by `barcode`/`id` (`L125`).
   - `resolveLabelReading()` + `matchByProductCode()` (`barcode-label-ocr.utils.ts:71-150`): copies the full catalog via `parts.filter(p => !p.archived)` (`L98`), runs 4 nested linear loops over `candidates × activeParts` (`L72-93`, including a full `.filter()` at `L91`), then runs another loop over `barcodeCandidates × activeParts` (`L139-150`) that delegates back into `resolveScannedBarcode` (`L142`) for yet more linear scans.
   - `WizardStepProductsComponent.filteredProducts` (`wizard-step-products.component.ts:35-57`): linear `.filter()` with `.toLowerCase().includes(q)` (`L48-50`) across 5 fields, re-sorting the entire filtered array (`L52-56`) on every debounced keystroke without Turkish diacritic folding (`İ`/`ı`/`ş`/`ğ`/`ü`/`ö`/`ç`) or technical attribute indexing.
2. **Single-barcode data model limitation:**
   - `StokKarti` (`src/app/models/inventory.models.ts:3-32`) stores only a single optional `barcode?: string` (`L11`). Although `sku?: string` (`L18`) and `mpn?: string` (`L20`) exist on the interface, `mpn` is **never consulted** by `resolveScannedBarcode`, `resolveLabelReading`, `RequisitionModalLeftComponent`, or `WizardStepProductsComponent`!
   - A single warehouse product often carries multiple valid identifiers simultaneously (unit EAN-13, inner-pack ITF-14, pallet GS1-128, manufacturer MPN, supplier alias, historical legacy SKU, internal QR). None of these can be registered, tenant-isolated, or audited with verification provenance in the current schema.
3. **No multi-layer index fabric, Knowledge Graph, or feedback loop:**
   - There is no exact hash map, prefix/token inverted index, trigram fuzzy index, semantic attribute vector index, local IndexedDB delta cache, or Product Knowledge Graph.
   - Unmatched scans trigger ad-hoc direct `StokKarti` insertion with `Math.random()` IDs (`stock-movement-wizard.service.ts:153-161`, `inv-barcode-panel.component.ts:94-102`) without duplicate-identifier checking or capturing operator resolution feedback to improve future recognition.

### 7.2 Required AISRP Remediation
- Introduce a tenant-isolated `ProductIdentifierRecord` registry (`product_identifiers` table + `identifier-registry.utils.ts`) supporting unlimited active/historical identifiers per product across 10 schemes (`EAN`, `UPC`, `GTIN`, `SKU`, `MPN`, `QR`, `INTERNAL`, `ALIAS`, `HISTORICAL`, `PACKAGING`) with active uniqueness enforcement (`uq_active_product_identifier`).
- Replace linear `.find()` scans with the 5-layer **Intelligence Data Fabric** (Exact Map, Prefix/Token Inverted Index, Trigram Fuzzy Index, Semantic Attribute/HNSW Vector Index, Local IndexedDB Delta Store) + **Product Knowledge Graph** + 8-stage `resolveStockIdentity()` cascade.

---

## 8. Complete Dependency Map & Backward-Compatibility Matrix

### 8.1 Current Component & Module Dependency Graph

```mermaid
flowchart LR
  subgraph UI["UI Surfaces (Must Remain Backward-Compatible)"]
    AppHtml["app.html (L103)"]
    ReqModal["RequisitionModalComponent"]
    ReqLeft["RequisitionModalLeftComponent\n(Direct ZXing Bypass)"]
    StokModal["StokHareketiModalComponent"]
    WizStep["WizardStepProductsComponent"]
    WizScan["WizardBarcodeScannerComponent\n(app-wizard-barcode-scanner)"]
    StoklarTab["StoklarTabComponent"]
    InvStock["InvStockViewComponent"]
    InvBarPanel["InvBarcodePanelComponent\n(app-inv-barcode-panel)"]
    InvInspect["InvProductInspectorComponent"]
  end

  subgraph Services["Feature Services & Barrel"]
    Barrel["inventory.barrel.ts (L33-34)"]
    WizSvc["StockMovementWizardService"]
    InvEngSvc["InventoryEngineService\n(scanBarcode L175)"]
    ScanSvc["BarcodeScannerService\n(providedIn: root)"]
  end

  subgraph Engines["Legacy Barcode & OCR Engines"]
    ImgUtil["barcode-image-reader.utils.ts\n(Tesseract.js + ZXing)"]
    OcrUtil["barcode-label-ocr.utils.ts\n(resolveLabelReading)"]
    BarUtil["barcode-engine.utils.ts\n(decodeBarcode / resolveScannedBarcode / SVG)"]
  end

  subgraph Tests["Existing Unit Tests"]
    SpecOcr["barcode-label-ocr.spec.ts"]
    SpecInv["inventory-intelligence-and-quotes.spec.ts"]
  end

  AppHtml --> ReqModal --> ReqLeft
  ReqLeft -. "Direct new BrowserMultiFormatReader()" .-> ZXing["@zxing/browser"]

  StokModal --> WizStep --> WizScan
  WizScan --> WizSvc
  WizSvc --> ScanSvc
  WizSvc --> OcrUtil

  StoklarTab --> InvStock --> InvBarPanel
  InvBarPanel --> ScanSvc
  InvBarPanel --> InvEngSvc
  InvBarPanel --> OcrUtil
  InvBarPanel --> BarUtil
  InvInspect --> BarUtil

  Barrel --> ScanSvc
  Barrel --> WizSvc

  InvEngSvc --> BarUtil
  ScanSvc --> ImgUtil
  ScanSvc --> OcrUtil
  ScanSvc --> ZXing
  ImgUtil --> ZXing
  ImgUtil --> Tess["tesseract.js"]
  OcrUtil --> BarUtil

  SpecOcr --> OcrUtil
  SpecInv --> BarUtil
```

### 8.2 Backward-Compatibility Contract During Migration

Every caller listed below must continue compiling and passing existing unit tests throughout phased AISRP adoption:

| Legacy Symbol / Selector | Current Callers (File:Line) | Public Contract to Preserve | AISRP Migration Strategy |
|---|---|---|---|
| `BarcodeScannerService` | `stock-movement-wizard.service.ts:12,30`, `inv-barcode-panel.component.ts:9,20`, `inventory.barrel.ts:33` | Signals (`isActive`, `isInitializing`, `isReadingLabel`, `scanMode`, `devices`, `selectedDeviceId`, `torchSupported`, `torchEnabled`, `errorKind`, `errorMessage`, `lastLabelReading`); methods (`start`, `stop`, `toggleTorch`, `switchCamera`, `captureAndReadLabel`, `readLabelImageFile`, `resolveDualLabel`, `resolveProduct`) | Delegate internally to `CameraLeaseManager`, `decoder-adapter.utils`, `ScanPresenceState`, and AISRP `resolveStockIdentity` while keeping legacy facade methods operational |
| `WizardBarcodeScannerComponent` (`<app-wizard-barcode-scanner>`) | `wizard-step-products.component.ts:7,13`, `wizard-step-products.component.html:27` | `@Output() switchToSearch`, camera start/stop, photo upload, manual input, missing-product quick-add | Upgrade internally to consume AISRP session/presence/disambiguation UI (`ambiguous_match` picker + evidence chips) |
| `InvBarcodePanelComponent` (`<app-inv-barcode-panel>`) | `inv-stock-view.component.ts:10,20`, `inv-stock-view.component.html:95` | `input() previewCode`, `output() scannedPart`, `output() scannedLocation` | Route lookup and photo analysis through AISRP unified resolver + local index fabric without breaking parent bindings |
| `RequisitionModalLeftComponent` (`<app-requisition-modal-left>`) | `requisition-modal.component.ts:3,8`, `requisition-modal.component.html:4` | `startScanner()`, `stopScanner()`, populates `reqs.selectStockForRequisition(stock)` | Remove direct `BrowserMultiFormatReader` instantiation (`L3,37`) and timer race (`L27`); migrate to AISRP camera controller + resolver |
| `InventoryEngineService.scanBarcode(raw)` | `inv-barcode-panel.component.ts:49` | Returns `BarcodeResolutionResult`, updates `lastScanResult` signal | Back by AISRP exact + multi-layer lookup while preserving `BarcodeResolutionResult` shape (including `SL` location & `SI` stock-item dispatch) |
| `encodeShortBarcode`, `decodeBarcode`, `resolveScannedBarcode`, `generateBarcodeSvgBars` | `inventory-engine.service.ts:12`, `inv-barcode-panel.component.ts:7`, `inv-product-inspector.component.ts:5`, `barcode-label-ocr.utils.ts:2`, `inventory-intelligence-and-quotes.spec.ts:7` | Exported pure functions in `barcode-engine.utils.ts` | Keep all exported signatures intact and green in `inventory-intelligence-and-quotes.spec.ts`; wire AISRP `aurolis_internal` QR/short-code classification to match `INV-<TYPE>-<ID>` |
| `extractProductCodeCandidates`, `extractProductNameFromLabel`, `resolveLabelReading` | `barcode-scanner.service.ts:11`, `inv-barcode-panel.component.ts:8`, `barcode-label-ocr.spec.ts:4-8` | Exported pure functions & `LabelMatchResult` / `LabelReadingInput` types | Preserve signatures for existing callers & `barcode-label-ocr.spec.ts`; augment with AISRP `understandProductLabel()` and 8-stage `resolveStockIdentity()` |
| `StockMovementWizardService.handleScannedCode` / `handleLabelReading` / `confirmAddMissingScannedPart` | `wizard-barcode-scanner.component.ts:30,35,41,48,61,82,96` | Wizard item accumulation + receipt commit (`executeReceiptTx`) | Connect to AISRP `ScanSessionRecord` monotonic event ingestion so `saveReceipt()` commits from verified session items with zero duplicate/stale writes |

---

## 9. Phase 0 Audit Sign-Off & Transition to AISRP

All audit findings above have been verified directly against the current working tree. The target architecture resolving RC-1 through RC-5—covering Edge vs. Central Intelligence separation, the 6-channel capture pipeline, 5-layer Intelligence Data Fabric, Product Knowledge Graph, Unified Scan Session & Presence State Machine, Rust `aisrp-core`/`aisrp-api` endpoints, and PostgreSQL schema—is specified in [`docs/aisrp/AISRP_ARCHITECTURE.md`](./AISRP_ARCHITECTURE.md).
