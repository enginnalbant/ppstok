# AISRP Architecture — Aurolis Intelligent Stock Recognition Platform

**Repository:** `enginnalbant/ppstok` (Aurolis / PPStok)  
**Version:** `1.0` (`2026-12-14`)  
**Prerequisite Audit:** [`docs/aisrp/PHASE0_AUDIT_REPORT.md`](./PHASE0_AUDIT_REPORT.md)

---

## 1. Architectural Vision & Design Principles

The **Aurolis Intelligent Stock Recognition Platform (AISRP)** replaces fragmented ZXing/Tesseract/linear-scan paths with a unified, deterministic-first, hybrid Edge + Central architecture for industrial stock identification and movement operations.

### Core Architectural Invariants
1. **Deterministic First, AI Bounded:** Verified exact identifiers (`EAN`, `UPC`, `GTIN`, `SKU`, `MPN`, internal `INV-PA-*`) resolve immediately (`aiUsed: false`, `indexPath: 'exact'`) and **cannot** be overridden by AI heuristics or rerankers.
2. **Strict Input Validity:** Invalid GS1 Mod-10 check digits are rejected immediately as `invalid_input` (never coerced into an exact match). Significant leading zeros and original `rawValue` strings are always preserved.
3. **Zero Stock-Quantity Bias:** Current stock balance (`initialQty` / `currentStock`) is **never** used as product identity evidence or ranking weight.
4. **Human-in-the-Loop Governance:** AI-generated identifiers, aliases, and graph relations always start as `verificationStatus: 'pending'`. Inferred `SIMILAR_TO` edges are never silently promoted to confirmed `SUBSTITUTE_FOR`. Competing top candidates yield `ambiguous_match` for operator confirmation.
5. **Single Camera Ownership & Monotonic Sessions:** Only one active `MediaStream` lease exists globally (`CameraLeaseManager`). Every scan event carries `(sessionId, sequence, eventId)` and passes through a 3-phase Presence State Machine (`ABSENT` / `PRESENT_EMITTED` / `REARMING`) rather than a blind wall-clock cooldown.
6. **Zero Auto-Navigation on QR Payloads:** QR classification enforces `allowAutoNavigate: false` unconditionally.

---

## 2. Edge Intelligence vs. Central Intelligence Separation

AISRP separates latency-critical optical capture, validation, and offline lookup on the **Edge** (Angular 21 browser/mobile/desktop runtime + IndexedDB) from authoritative multi-tenant indexing, Knowledge Graph persistence, semantic vector search, feedback promotion, and model governance in **Central Intelligence** (Rust `aisrp-core` / `aisrp-api` + PostgreSQL with `pg_trgm` and `pgvector`).

```mermaid
flowchart TD
  subgraph Edge["Edge Intelligence (Browser / Mobile / Desktop — Angular 21 + core/aisrp)"]
    direction TB
    E1["6 Input Channels\n(Camera, QR/GS1, Photo/OCR, HID Wedge, Manual/Semantic, Batch/API)"]
    E2["Single Camera Controller\n(CameraLeaseManager + rVFC 5-10 fps + Lock)"]
    E3["Vision Quality Gate\n(analyzeImageQuality + Selective Enhancement)"]
    E4["Unified Decoder Adapter\n(Native BarcodeDetector -> ZXing Fallback)"]
    E5["Parsers & Label Understanding\n(Mod-10, GS1-128/DL, QR Security, Industrial Label OCR)"]
    E6["Edge Index Fabric & Offline Store\n(In-Memory 4-Layer Index + IndexedDB Delta Store)"]
    E7["Edge Session & Presence Engine\n(ABSENT/PRESENT_EMITTED/REARMING + Monotonic Sequence)"]

    E1 --> E2 --> E3 --> E4 --> E5 --> E7
    E1 --> E5
    E5 --> E6
    E6 --> E7
  end

  subgraph Sync["Versioned REST / Delta Sync Boundary (/api/v1/aisrp/*)"]
    API["Axum HTTP API Gateway\n(rust/crates/aisrp-api)"]
  end

  subgraph Central["Central Intelligence (Rust aisrp-core + PostgreSQL)"]
    direction TB
    C1["aisrp-core Domain Engines\n(barcode_gs1, resolver, graph, session, learning)"]
    C2["5-Layer Intelligence Data Fabric\n(Exact Unique Index, Prefix/Token, pg_trgm, pgvector HNSW, Delta Feed)"]
    C3["Product Knowledge Graph\n(knowledge_nodes + knowledge_edges + Recursive CTE)"]
    C4["Bounded AI Gateway / Reranker\n(Top 10-30 Candidates Only + Explainable Evidence)"]
    C5["Learning & Model Governance\n(scan_feedback, Verified Alias Promotion, ai_model_registry, sync_outbox)"]
    PG[("PostgreSQL\n(14 AISRP Tables + pg_trgm + vector)")]

    C1 --> C2
    C1 --> C3
    C1 --> C4
    C1 --> C5
    C2 --> PG
    C3 --> PG
    C5 --> PG
  end

  subgraph Downstream["Existing Inventory & Purchasing Execution"]
    SM["Stock Movement Engine\n(StockMovementWizardService / executeReceiptTx / executeStockOperation)"]
    PR["Purchasing Requisition\n(RequisitionModalLeftComponent / RequisitionsService)"]
  end

  E7 <--> API
  E6 <-->|"GET /index/delta & Offline Queue Replay"| API
  API <--> C1
  E7 -->|"Verified ScanSessionItem[]"| SM
  E7 -->|"Verified StokKarti Selection"| PR
```

### Responsibility Matrix

| Concern | Edge Intelligence (`src/app/core/aisrp/*`) | Central Intelligence (`rust/crates/aisrp-*` + PostgreSQL) |
|---|---|---|
| Camera & HID Capture | Exclusively owned (`CameraLeaseManager`, `HidScannerBuffer`) | Not applicable |
| Image Quality & Decoding | Exclusively owned (`analyzeImageQuality`, native `BarcodeDetector`, ZXing fallback, selective contrast enhancement) | Receives structured `RecognitionEvent` or uploaded label text/image via `/labels/analyze` |
| Mod-10, GS1 & QR Parsing | Runs immediately at edge (`<2ms`) to reject garbage frames | Re-validated authoritatively in `aisrp-core::barcode_gs1` |
| Exact / Fuzzy / Attribute Resolution | Sub-10ms local lookup against IndexedDB + in-memory 4-layer index (works offline) | Authoritative multi-tenant lookup across full catalog, `pg_trgm`, `pgvector` HNSW, and Knowledge Graph |
| Bounded AI Reranking | Deterministic edge evidence scoring when offline | Provider-independent reranker over top 10–30 retrieved candidates |
| Session & Presence State | Frame-level presence (`ABSENT`/`PRESENT_EMITTED`/`REARMING`), local UI state | Immutable `scan_events` ledger, `(session_id, sequence)` uniqueness, `event_id` idempotency |
| Feedback & Model Lifecycle | Captures operator confirmations/corrections (queued if offline) | Deduplicates `scan_feedback`, promotes verified aliases via `sync_outbox`, manages `ai_model_registry` rollbacks |

---

## 3. End-to-End Pipeline Architecture

Every recognition source converges into a single typed `RecognitionEvent` stream (`src/app/models/aisrp-recognition.models.ts`), passes through the Unified Identification Engine and Intelligence Data Fabric, is committed into a monotonic `ScanSessionRecord`, and finally hands verified line items to the atomic Stock Movement Engine.

```mermaid
flowchart LR
  subgraph Channels["6 Input Channels"]
    CH1["1. Live Camera\n(1D & 2D Barcodes)"]
    CH2["2. QR & GS1\n(Digital Link / Internal)"]
    CH3["3. Photo / Frame OCR\n(Industrial Labels)"]
    CH4["4. HID Wedge Gun\n(USB / Bluetooth <60ms)"]
    CH5["5. Manual / Semantic\n(SKU / Technical Query)"]
    CH6["6. Batch / File / API\n(Resolve Batch)"]
  end

  subgraph UIE["Unified Identification Engine"]
    VAL["Validation & Parsing\n(Mod-10, GS1 AI 01/10/11/17/21, QR Classifier)"]
    NORM["Universal Normalizer\n(Leading-Zero Safe, Turkish NFKD, OCR Swap Candidates, Technical Attributes)"]
    RES["8-Stage Stock Resolver\n(resolveStockIdentity)"]
  end

  subgraph Fabric["Intelligence Data Fabric"]
    L1["L1: Exact Identifier Map"]
    L2["L2: Prefix & Token Inverted Index"]
    L3["L3: Trigram Fuzzy Index"]
    L4["L4: Semantic Attribute / HNSW Vector"]
    L5["L5: Edge IndexedDB Delta Store"]
    KG["Product Knowledge Graph\n(10 Node Types / 11 Edge Types)"]
  end

  subgraph Session["Unified Scan Session Engine"]
    PRES["Presence State Machine\n(ABSENT -> PRESENT_EMITTED -> REARMING)"]
    GUARD["Monotonic Sequence & Idempotency\n(seq > lastSequence, eventId Set)"]
    POLICY["Duplicate Policy\n(quantity_accumulation / unique_product / serialized_item)"]
  end

  subgraph Ops["Stock Movement Engine"]
    WIZ["Atomic Receipt & Ledger Commit\n(executeReceiptTx / executeStockOperation)"]
  end

  CH1 & CH2 & CH3 & CH4 & CH5 & CH6 --> VAL --> NORM --> RES
  RES <--> L1 & L2 & L3 & L4 & L5 & KG
  RES --> PRES --> GUARD --> POLICY --> WIZ
```

### 3.1 The 6 Input Channels

| # | Channel (`AisrpInputChannel`) | Edge Adapter / Module | Normalized Output |
|---|---|---|---|
| 1 | **Live Camera Barcode/2D** (`camera`, `barcode`) | `camera-controller.utils.ts` + `decoder-adapter.utils.ts` (Native `BarcodeDetector` / ZXing covering 14 symbologies: `EAN_8`, `EAN_13`, `UPC_A`, `UPC_E`, `CODE_128`, `CODE_39`, `ITF`, `ITF_14`, `GS1_128`, `GS1_DATAMATRIX`, `DATA_MATRIX`, `QR_CODE`, `PDF417`, `AZTEC`) | `RecognitionEvent` with `BarcodeValidationResult` |
| 2 | **QR & GS1 Digital Link** (`qr`) | `qr-intelligence.utils.ts` + `gs1-parser.utils.ts` (`aurolis_internal`, `gs1_digital_link`, `structured_json`, `stock_code`, `product_url`, `plain_text`) | `RecognitionEvent` with `QrIntelligenceResult` (`allowAutoNavigate: false`) + `Gs1ParsedData` |
| 3 | **Photo / Video-Frame Label OCR** (`ocr`, `label`, `image`) | `image-quality.utils.ts` + `label-understanding.utils.ts` (quality gate + selective enhancement + structured industrial field extractor) | `RecognitionEvent` with `LabelUnderstandingResult` (`ExtractedLabelField[]`) |
| 4 | **USB / Bluetooth HID Scanner** (`hid`) | `hid-scanner.utils.ts` (`HidScannerBuffer` detecting `<60ms` inter-keystroke bursts ending in `Enter`/`Tab`, ignoring slow human typing) | `RecognitionEvent` (`source: 'hid'`) |
| 5 | **Manual Code & Technical Semantic Search** (`manual`) | `normalizer.utils.ts` + `ai-gateway.utils.ts` (`universalSemanticStockSearch` supporting queries like `BMB BŞL VİDA M8X30 ZN`, `6204 2RS`, `galvanizli civata`) | `ProductResolutionResult` with ranked `ResolutionCandidate[]` |
| 6 | **Batch Import & API Resolution** (`POST /resolve/batch`) | `aisrp-api::handlers_intel` + `aisrp-core::resolver` | Batch array of `ProductResolutionResult` |

### 3.2 8-Stage Resolution Cascade & AI Authority Boundary

```mermaid
flowchart TD
  IN["Incoming RecognitionEvent"] --> S1{"Stage 1: Barcode / GS1 Checksum Valid?"}
  S1 -->|"No (Mod-10 Failed)"| R_INV["Return status = invalid_input\n(aiUsed = false, Never Exact Match)"]
  S1 -->|"Yes / Non-GTIN"| S2{"Stage 2: L1 Exact Verified Identifier Match?\n(tenantId + scheme + canonicalValue)"}
  S2 -->|"Single Verified Hit"| R_EX1["Return status = exact_match\n(aiUsed = false, indexPath = exact)\nAI CANNOT OVERRIDE"]
  S2 -->|"No"| S3{"Stage 3: Exact SKU / MPN Match?"}
  S3 -->|"Single Hit"| R_EX2["Return status = exact_match\n(aiUsed = false, indexPath = exact)"]
  S3 -->|"No"| S4{"Stage 4: Verified Alias / Historical Code?"}
  S4 -->|"Verified Unique Hit"| R_EX3["Return exact_match or probable_match"]
  S4 -->|"No"| RETRIEVE["Stages 5-7: Hybrid Candidate Retrieval\nL2 Prefix/Token + L3 Trigram Fuzzy\n+ L4 Semantic Attribute Vector + Knowledge Graph Context"]
  RETRIEVE --> CAND{"Candidate Count > 0?"}
  CAND -->|"0 Candidates"| R_UNM["Return status = unmatched\n(Offer Guided Creation / Feedback)"]
  CAND -->|"1..N Candidates"| S8["Stage 8: Bounded AI Reranker\n(Top 10-30 Candidates Only,\nStock Qty Strictly Excluded)"]
  S8 --> CAL{"Calibrated Confidence & Margin Check"}
  CAL -->|"High Score & Clear Margin"| R_PROB["Return status = probable_match\n(Explainable ResolutionEvidence[])"]
  CAL -->|"Competing Top-2 Within Margin"| R_AMB["Return status = ambiguous_match\n(UI Prompts Operator Disambiguation)"]
  CAL -->|"Below Minimum Threshold"| R_UNM
```

---

## 4. Intelligence Data Fabric (5 Index Layers + Product Knowledge Graph)

### 4.1 The 5 Index Layers

| Layer | Backing Structure (Edge / Central) | Key / Representation | Purpose & Complexity |
|---|---|---|---|
| **Layer 1: Exact Identifier Index** | Edge: `Map<string, ProductIdentifierRecord[]>`<br>Central: PostgreSQL partial unique B-tree `uq_active_product_identifier` on `(tenant_id, scheme, canonical_value) WHERE is_active = TRUE` | Canonical barcode (leading zeros preserved), GTIN-14, normalized SKU, MPN, internal `INV-PA-*` | `O(1)` / `O(log N)` deterministic exact identity resolution |
| **Layer 2: Prefix & Token Inverted Index** | Edge: Inverted `Map<token, Set<productId>>`<br>Central: PostgreSQL Full-Text GIN (`to_tsvector`) | Turkish-safe NFKD folded tokens (`İ->i`, `ı->i`, `ş->s`, `ğ->g`, `ü->u`, `ö->o`, `ç->c`) + punctuation-preserving SKU prefixes | Instant typeahead, prefix lookup, and multi-token SKU/name filtering |
| **Layer 3: Trigram Fuzzy Index** | Edge: 3-gram inverted index with Dice/Jaccard scoring<br>Central: PostgreSQL `pg_trgm` GIN index (`gin_trgm_ops`) | Character 3-grams over normalized product names, codes, aliases, and OCR swap variants (`0↔O`, `1↔I↔L`, `5↔S`, `8↔B`) | Typo tolerance and OCR character-confusion recovery |
| **Layer 4: Semantic Attribute & Vector Index** | Edge: Deterministic normalized sparse/dense attribute vector + cosine similarity<br>Central: `product_embeddings` table with `pgvector` HNSW (`vector_cosine_ops`) | Extracted technical attributes (`diameter`, `length`, `headType`, `material`, `surface`, `bearingCode`, `seal`, `productType`) + dense embeddings | Attribute-aware semantic stock search (`BMB BŞL VİDA M8X30 ZN` -> `Bombe Başlı Galvanizli Vida M8x30`) |
| **Layer 5: Local Edge IndexedDB Delta Store** | `AisrpLocalIndexStore` (`local-indexeddb.utils.ts`) with in-memory SSR/Node fallback | Cached `AisrpLocalCatalogEntry[]`, cursor watermark, staleness check (`isLocalCatalogStale`), and offline mutation queue | Offline-capable warehouse scanning with incremental sync via `GET /api/v1/aisrp/index/delta` |

### 4.2 Product Knowledge Graph

Backed by `knowledge_nodes` and `knowledge_edges` in PostgreSQL (with `idx_graph_outgoing`, `idx_graph_incoming`, and recursive CTE traversal) and `knowledge-graph.utils.ts` at the edge:

- **10 Node Types (`AisrpGraphNodeType`):** `Product`, `Identifier`, `Brand`, `Category`, `Attribute`, `Label`, `Warehouse`, `Location`, `Batch`, `Serial`.
- **11 Relation Types (`AisrpGraphRelationType`):** `HAS_IDENTIFIER`, `HAS_ATTRIBUTE`, `BELONGS_TO_CATEGORY`, `HAS_BRAND`, `SAME_PRODUCT_FAMILY_AS`, `SIMILAR_TO`, `SUBSTITUTE_FOR`, `PACKAGED_AS`, `STORED_AT`, `ASSOCIATED_WITH_BATCH`, `OBSERVED_ON_LABEL`.
- **Provenance & Verification Governance:** Every edge records `(tenant_id, source, confidence, verification_status, created_at)`. Recursive BFS/CTE traversal supports configurable depth bounds and strictly forbids promoting an inferred `SIMILAR_TO` edge into a confirmed `SUBSTITUTE_FOR` relation without explicit human approval.

---

## 5. Unified Scan Session & Presence State Machine

To eliminate RC-2 (phantom quantity inflation from `cooldownMs = 1500` and stale async OCR overwrites), AISRP separates **session lifecycle** (`ScanSessionState`) from **barcode presence tracking** (`ScanPresencePhase`).

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> INITIALIZING: startSession() + acquire CameraLease
  INITIALIZING --> ACTIVE: MediaStream Ready / HID Ready
  INITIALIZING --> IDLE: Permission Denied / Hardware Error
  ACTIVE --> PAUSED: pauseSession() / Tab Hidden
  PAUSED --> ACTIVE: resumeSession()
  ACTIVE --> RECOGNIZING: Frame Decoded or HID Burst or OCR Triggered
  RECOGNIZING --> RESOLVING: Valid Event (seq > lastSequence & new eventId)
  RECOGNIZING --> ACTIVE: Stale seq / Duplicate eventId / Suppressed by Presence
  RESOLVING --> MATCHED: exact_match or probable_match
  RESOLVING --> UNRESOLVED: ambiguous_match or unmatched or invalid_input
  MATCHED --> ACTIVE: Apply DuplicatePolicy (sequential mode)
  MATCHED --> REVIEW: Single Mode or Operator Opens Review
  UNRESOLVED --> MATCHED: Operator Selects Candidate / Creates Card + Records Feedback
  UNRESOLVED --> ACTIVE: Operator Dismisses / Continues Scanning
  ACTIVE --> REVIEW: Operator Finishes Scanning
  REVIEW --> READY_FOR_OPERATION: All Line Items Validated
  READY_FOR_OPERATION --> COMPLETED: POST /sessions/{id}/complete to Atomic Stock Receipt
  COMPLETED --> [*]
```

### Frame-Level Presence State Machine (`ScanPresencePhase`)

```mermaid
stateDiagram-v2
  [*] --> ABSENT
  ABSENT --> PRESENT_EMITTED: New Barcode Signature Detected (Emit Event #N)
  PRESENT_EMITTED --> PRESENT_EMITTED: Same Signature Still In View (Suppress, suppressedCount++)
  PRESENT_EMITTED --> PRESENT_EMITTED: Different Signature Detected (Emit Event #N+1, Update activeSignature)
  PRESENT_EMITTED --> REARMING: Target Absent for 1..K-1 Frames (absentFrameStreak++)
  REARMING --> PRESENT_EMITTED: Same Signature Reappears Before K Frames (Suppress Jitter)
  REARMING --> ABSENT: Target Absent for >= K Consecutive Frames (Rearmed)
```

### Duplicate Policies (`DuplicatePolicy`)
- `quantity_accumulation`: Subsequent re-armed scans of the same `productId` increment `ScanSessionItem.quantity` (standard receiving/picking).
- `unique_product`: Prevents duplicate line additions for the same `productId` (e.g., requisition selection or catalog lookup).
- `serialized_item`: Requires distinct `serialNumber` (from GS1 AI `21` or unique barcode) per scan; blocks duplicate serials within the session.

---

## 6. Versioned REST API Contract (`/api/v1/aisrp/*`)

Implemented in `rust/crates/aisrp-api` (Axum 0.7 router backed by `aisrp-core`):

| # | Method | Endpoint | Purpose | Key Request Fields | Key Response Fields | Idempotency / Notes |
|---|---|---|---|---|---|---|
| 1 | `POST` | `/api/v1/aisrp/sessions` | Create a new scan session | `tenant_id`, `mode` (`single`/`sequential`), `duplicate_policy`, `draft_operation_type` | `session_id`, `state: "ACTIVE"`, `last_sequence: 0`, `created_at` | Creates tenant-scoped session record |
| 2 | `GET` | `/api/v1/aisrp/sessions/:id` | Retrieve session state, events, and accumulated items | Path `id` (+ tenant header/query) | Full `ScanSessionRecord` (`state`, `last_sequence`, `items[]`, `events[]`) | Safe read-only snapshot |
| 3 | `POST` | `/api/v1/aisrp/resolve` | Resolve a single `RecognitionEvent` through the 8-stage cascade | `tenant_id`, `event` (`event_id`, `source`, `raw_value`, `format`, `gs1`, `label`) | `ProductResolutionResult` (`status`, `confidence`, `matched_product_id`, `competing_candidates[]`, `evidences[]`, `ai_used`, `index_path`, `latency_ms`) | Stateless, deterministic-first |
| 4 | `POST` | `/api/v1/aisrp/resolve/batch` | Resolve a batch of recognition events (imports, bulk counts) | `tenant_id`, `events[]` | `results[]` (`ProductResolutionResult[]`), `summary` counts | Bounded batch size per request |
| 5 | `POST` | `/api/v1/aisrp/sessions/:id/events` | Append an immutable recognition event to a session & evaluate policy | `event_id`, `sequence`, `source`, `raw_value`, `format`, `timestamp`, `gs1`, `label` | `accepted`, `stale_rejected`, `duplicate_suppressed`, `resolution`, updated `session` | Idempotent on `event_id`; rejects `sequence <= last_sequence` |
| 6 | `POST` | `/api/v1/aisrp/sessions/:id/items` | Confirm/adjust a session item (e.g. operator resolves `ambiguous_match` or edits qty) | `product_id`, `product_code`, `quantity`, `serial_numbers[]`, `batch_number`, `event_id` | Updated `ScanSessionItem` & `session.items[]` | Validates serial uniqueness under `serialized_item` policy |
| 7 | `POST` | `/api/v1/aisrp/sessions/:id/complete` | Finalize session into `COMPLETED` state ready for atomic stock commit | `operator_id`, `operation_type` (`RECEIVE`/`ISSUE`/`ADJUST`/`TRANSFER`), `idempotency_key` | `session_id`, `state: "COMPLETED"`, `completed_at`, verified `items[]` | Idempotent completion guard |
| 8 | `POST` | `/api/v1/aisrp/labels/analyze` | Parse raw OCR/label text into structured industrial fields & resolve candidates | `tenant_id`, `raw_text`, `barcode_value`, `template_hint` | `LabelUnderstandingResult` (`fields[]`, `attributes`, `gs1`) + `ProductResolutionResult` | Does not auto-verify extracted fields (`validation_status: "pending"`) |
| 9 | `POST` | `/api/v1/aisrp/search/semantic` | Attribute-aware hybrid semantic stock search (e.g. `BMB BŞL VİDA M8X30 ZN`) | `tenant_id`, `query`, `category_filter`, `limit` (10–30) | Ranked `ResolutionCandidate[]`, parsed technical `attributes`, `evidences[]` | Stock quantity excluded from ranking score |
| 10 | `POST` | `/api/v1/aisrp/feedback` | Submit operator correction/confirmation for learning & alias promotion | `tenant_id`, `event_id`, `original_input`, `selected_product_id`, `added_alias`, `reason`, `approve_alias` | `feedback_id`, `deduplicated`, `verification_status`, `promoted_alias_id` | Deduplicated; enqueues `sync_outbox` job on verified promotion |
| 11 | `GET` | `/api/v1/aisrp/index/delta` | Fetch incremental catalog/identifier updates for Edge IndexedDB sync | Query `tenant_id`, `since_version` / `since_timestamp`, `limit` | `cursor`, `upserts[]` (`AisrpLocalCatalogEntry[]`), `deletes[]`, `has_more` | Drives Layer 5 offline cache freshness |
| 12 | `GET` | `/api/v1/aisrp/models/status` | Inspect active, shadow, and rolled-back model registry entries & metrics | Optional `task` / `runtime` filter | `models[]` (`AisrpModelRegistryEntry[]`), latest `ai_evaluation_runs` summary | Supports safe canary & rollback visibility |

---

## 7. PostgreSQL Schema Summary (`migrations/20261214_001_aisrp_schema.sql`)

The schema extends the existing inventory platform **without duplicating** core product master or stock ledger tables (`StokKarti` / `StockReceipt` / `InventoryLedger` remain the sole source of truth for balances).

### Required Extensions
- `CREATE EXTENSION IF NOT EXISTS pg_trgm;` — Trigram GIN fuzzy matching on normalized product names, SKUs, and aliases.
- `CREATE EXTENSION IF NOT EXISTS vector;` — `pgvector` HNSW cosine similarity index for semantic embeddings.

### 14 Domain Tables & Key Indexes

| # | Table | Responsibility | Critical Constraints & Indexes |
|---|---|---|---|
| 1 | `product_identifiers` | Multi-identifier registry (`EAN`, `UPC`, `GTIN`, `SKU`, `MPN`, `QR`, `INTERNAL`, `ALIAS`, `HISTORICAL`, `PACKAGING`) | Partial unique index `uq_active_product_identifier` on `(tenant_id, scheme, canonical_value) WHERE is_active = TRUE`; `verification_status` (`pending`/`verified`/`rejected`) |
| 2 | `product_aliases` | Operator-verified & supplier alternate names/codes | Tenant-scoped index on `(tenant_id, normalized_alias)` + `pg_trgm` GIN index |
| 3 | `product_attributes` | Normalized technical specs (`diameter`, `length`, `material`, `surface`, `bearing_code`, etc.) | Composite index on `(tenant_id, attr_key, normalized_value)` |
| 4 | `product_embeddings` | Dense semantic vectors tied to `product_id` & `model_version` | HNSW index using `vector_cosine_ops` |
| 5 | `knowledge_nodes` | Typed entities (`Product`, `Identifier`, `Brand`, `Category`, `Attribute`, `Label`, `Warehouse`, `Location`, `Batch`, `Serial`) | Unique `(tenant_id, node_type, entity_id)` |
| 6 | `knowledge_edges` | Directed provenance-tracked relations with `confidence` & `verification_status` | `idx_graph_outgoing (tenant_id, from_node_id, relation_type)`, `idx_graph_incoming (tenant_id, to_node_id, relation_type)` + recursive CTE traversal function/view |
| 7 | `scan_sessions` | Persistent session header (`mode`, `state`, `duplicate_policy`, `last_sequence`) | Index on `(tenant_id, state, updated_at DESC)` |
| 8 | `scan_events` | Append-only immutable recognition event audit log | Unique `(session_id, sequence)` enforcing monotonic ordering + unique `(tenant_id, event_id)` for idempotency |
| 9 | `scan_session_items` | Accumulated verified line items per session (qty, serials, batch, expiry, resolution status) | Foreign key to `scan_sessions`, index on `(session_id, product_id)` |
| 10 | `scan_feedback` | Operator disambiguation & correction log for learning loop | Deduplication key on `(tenant_id, original_input, selected_product_id)` + `verification_status` |
| 11 | `label_templates` | Vendor/industrial label layout extraction templates & regex/anchor hints | Index on `(tenant_id, vendor_code, is_active)` |
| 12 | `ai_model_registry` | Versioned model catalog (`native_api`, `zxing_browser`, `paddle_ocr`, `onnx_wasm`, `onnx_webgpu`, `rust_native`) | Active/shadow/rolled_back status + `rollback_version` pointer |
| 13 | `ai_evaluation_runs` | Offline/shadow accuracy, recall@K, latency, and calibration benchmarks per model version | Foreign key to `ai_model_registry` |
| 14 | `sync_outbox` | Transactional outbox for index refresh, embedding rebuild, alias promotion, and edge delta fan-out | Partial index on unprocessed jobs `(status, available_at)` |

Additional lexical indexes: Trigram GIN (`gin_trgm_ops`) and full-text GIN (`to_tsvector`) indexes over normalized product search text/aliases for Layer 2 & Layer 3 retrieval.

---

## 8. Security & Governance Guardrails

| Category | Guardrail | Enforcement Point |
|---|---|---|
| **Multi-Tenant Isolation** | Every identifier lookup, graph traversal, session, feedback record, and delta sync is scoped by `tenant_id`. Cross-tenant identifier leakage is impossible. | `uq_active_product_identifier`, `aisrp-core::resolver`, `aisrp-core::graph`, `identifier-registry.utils.ts` |
| **QR Payload Safety** | `QrIntelligenceResult.allowAutoNavigate` is statically typed `false`. URLs are parsed only for host/GS1 extraction and displayed as inert text summaries—never auto-opened or executed. | `qr-intelligence.utils.ts`, `aisrp-core::barcode_gs1` |
| **AI Authority Boundary** | Verified exact identifier matches short-circuit with `aiUsed: false`. Invalid Mod-10 check digits return `invalid_input`. Reranker input is strictly bounded to top 10–30 retrieved candidates. | `stock-resolver.utils.ts`, `ai-gateway.utils.ts`, `aisrp-core::resolver` |
| **Zero Stock-Qty Bias** | Product `initialQty` / `currentStock` / `reservedQty` are excluded from all lexical, vector, and reranker feature vectors so out-of-stock products remain equally recognizable. | `ai-gateway.utils.ts`, `aisrp-core::resolver` + automated unit test assertion |
| **Pending-by-Default Learning** | AI-extracted label fields, inferred identifiers, and inferred graph edges start at `verificationStatus: 'pending'`. `SIMILAR_TO` is never auto-promoted to `SUBSTITUTE_FOR`. | `identifier-registry.utils.ts`, `knowledge-graph.utils.ts`, `learning-engine.utils.ts`, `aisrp-core::learning` |
| **Model Safety & Rollback** | Model changes follow `shadow` -> evaluation (`ai_evaluation_runs`) -> `active`, with one-step deterministic rollback (`rollbackModelVersion`) to `rollbackVersion`. | `learning-engine.utils.ts`, `ai_model_registry` |
| **Codebase Architecture Rules** | Layer boundaries (`models/` -> none; `core/` -> `models/` only; `features/` -> `core/` & `models/`), extensionless TS imports, 0 circular dependencies, effective line budgets (`<=150` utils/UI/models, `<=200` services/Rust, `<=250` tests), and zero secrets committed. | `npm run check:arch`, `npm run check:all`, `npm run index:check` |

---

## 9. Performance Budgets

| Operation / Metric | Edge Target (p95) | Central API Target (p95) | Enforcement / Telemetry Field |
|---|---|---|---|
| Camera Initialization (`getUserMedia` + Lease) | `<= 600 ms` | N/A | `AisrpTelemetrySnapshot.cameraInitMs` |
| Live Frame Decode Loop Cadence | `5–10 fps` adaptive (`100–200 ms` interval, 0 overlapping jobs) | N/A | `camera-controller.utils.ts` processing lock |
| Native `BarcodeDetector` Single-Frame Decode | `<= 15 ms` | N/A | `RecognitionEvent.decodeDurationMs` |
| ZXing Fallback Single-Frame Decode | `<= 45 ms` | N/A | `RecognitionEvent.decodeDurationMs` |
| Layer 1 Exact Identifier Lookup | `<= 5 ms` | `<= 15 ms` | `AisrpTelemetrySnapshot.avgExactLookupMs` |
| Layer 2/3 Prefix + Trigram Fuzzy Lookup | `<= 25 ms` (10k catalog) | `<= 40 ms` (100k+ catalog) | `ProductResolutionResult.latencyMs` |
| Hybrid Semantic + Bounded AI Rerank (10–30 cands) | `<= 60 ms` (deterministic edge) | `<= 250 ms` (central reranker) | `AisrpTelemetrySnapshot.avgAiResolveMs` |
| Selective Image Quality Check (`analyzeImageQuality`) | `<= 12 ms` | N/A | Invoked before enhancement/OCR |
| On-Demand Label OCR + Field Extraction | `<= 1500 ms` (never triggered on exact barcode hits) | `<= 400 ms` (`/labels/analyze`) | Triggered only on explicit capture or unmatched fallback |
| Edge IndexedDB Delta Sync (`GET /index/delta`) | `<= 100 ms` (500 delta rows) | `<= 80 ms` | `AisrpLocalIndexStore.applyCatalogDelta` |

---

## 10. Acceptance Criteria Checklist

### Phase 0 & Documentation
- [x] Real, line-numbered Phase 0 audit completed in [`docs/aisrp/PHASE0_AUDIT_REPORT.md`](./PHASE0_AUDIT_REPORT.md) covering all 8 legacy scanner/OCR/engine files and all callers.
- [x] Full architecture specification completed in [`docs/aisrp/AISRP_ARCHITECTURE.md`](./AISRP_ARCHITECTURE.md) with valid Mermaid diagrams, API contracts, PostgreSQL schema summary, guardrails, and budgets.

### Edge Capture, Vision & Recognition (`src/app/core/aisrp/{capture,vision,recognition}`)
- [ ] `CameraLeaseManager` enforces single active camera ownership with zero duplicate streams.
- [ ] `HidScannerBuffer` separates `<60ms` barcode-gun bursts from normal human typing.
- [ ] `decoder-adapter.utils.ts` uses native `BarcodeDetector` when available and `@zxing/browser` fallback across all 11+ formats without redundant dual decoding on the same frame.
- [ ] `barcode-validator.utils.ts` rejects invalid Mod-10 GTIN/EAN/UPC checksums (`valid: false`, `checkDigitValid: false`) and preserves leading zeros + original `rawValue`.
- [ ] `gs1-parser.utils.ts` parses GS1-128, GS1 DataMatrix, and GS1 Digital Link (AI `01`, `10`, `11`, `17`, `21`, `30`/`37`).
- [ ] `qr-intelligence.utils.ts` classifies all QR kinds and unconditionally enforces `allowAutoNavigate: false`.
- [ ] `image-quality.utils.ts` gates blur/contrast and runs enhancement selectively only after normal decode failure.
- [ ] `label-understanding.utils.ts` extracts structured industrial attributes (including `BRG-6204-2RS` and `BMB BŞL VİDA M8X30 ZN`) with per-field confidence and `validationStatus: 'pending'`.

### Identity, Multi-Layer Indexing, Knowledge Graph & AI (`src/app/core/aisrp/{identity,indexing,graph,intelligence}`)
- [ ] `normalizer.utils.ts` preserves barcode leading zeros, preserves SKU separators, folds Turkish Unicode safely, and extracts technical query attributes.
- [ ] `identifier-registry.utils.ts` supports multi-identifier products with tenant-scoped active uniqueness and pending status for AI associations.
- [ ] `multi-layer-index.utils.ts` implements Exact, Prefix/Token, Trigram Fuzzy, and Semantic Attribute Vector layers.
- [ ] `local-indexeddb.utils.ts` supports delta sync, staleness checks, offline queue, and Node/SSR fallback.
- [ ] `knowledge-graph.utils.ts` performs bounded recursive BFS traversal and never promotes `SIMILAR_TO` to `SUBSTITUTE_FOR`.
- [ ] `stock-resolver.utils.ts` & `ai-gateway.utils.ts`: exact verified match bypasses AI (`aiUsed: false`), invalid checksum returns `invalid_input`, competing candidates return `ambiguous_match`, and stock quantity never affects ranking.
- [ ] `learning-engine.utils.ts` supports feedback deduplication, verified alias promotion, model registry, and rollback.

### Rust Backend & PostgreSQL Schema (`migrations/` & `rust/crates/aisrp-*`)
- [ ] `migrations/20261214_001_aisrp_schema.sql` defines `pg_trgm`, `vector`, all 14 tables, `uq_active_product_identifier`, HNSW `vector_cosine_ops`, graph indexes + recursive CTE, and immutable `scan_events` constraints.
- [ ] `aisrp-core` & `aisrp-api` expose all 12 `/api/v1/aisrp/*` endpoints and pass `cargo fmt --check`, `cargo clippy -- -D warnings`, and `cargo test`.

### Integration, Backward Compatibility & Quality Gates
- [ ] Existing callers (`WizardBarcodeScannerComponent`, `InvBarcodePanelComponent`, `RequisitionModalLeftComponent`, `StockMovementWizardService`, `InventoryEngineService`) preserve public contracts while eliminating duplicate ZXing paths and `cooldownMs = 1500` races.
- [ ] `npm run check:all && npm run index:build && npm run index:check` passes with 0 errors and 0 architectural violations.
