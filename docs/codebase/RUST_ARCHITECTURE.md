# Rust / WebAssembly & Native CLI Architecture

- **Workspace (`Cargo.toml`):** Three zero-dependency crates: `rust/crates/siparis-domain` (pure ERP core), `rust/crates/siparis-wasm` (`cdylib` + `rlib`), and `rust/crates/siparis-cli` (native governance CLI).
- **Compiled Artifacts:** `src/assets/wasm/siparis_engine.wasm` (WASM) and `target/release/siparis-cli` (native binary).
- **TypeScript Bridges:** `src/app/core/wasm/{wasm-types,wasm-engine,wasm-analytics,wasm-cari-purchasing,wasm-text}.ts` (async init in `src/main.ts` with pure-TS fallback).

## Rust Source Modules
| File | Lines | Public Exports |
|---|---:|---|
| `rust/crates/aisrp-api/src/handlers_intel.rs` | 179 | `ResolveRequest`, `ResolveBatchRequest`, `ResolveBatchResponse`, `LabelAnalyzeRequest`, `SemanticSearchRequest`, `SemanticSearchResponse`, `IndexDeltaQuery`, `IndexDeltaResponse` |
| `rust/crates/aisrp-api/src/handlers_session.rs` | 173 | `CreateSessionRequest`, `EventIngestResponse`, `CompleteSessionRequest`, `ApiErrorBody` |
| `rust/crates/aisrp-api/src/main.rs` | 77 | `build_router` |
| `rust/crates/aisrp-api/src/state.rs` | 167 | `IndexDeltaEntry`, `AisrpState`, `bootstrap`, `record_delta` |
| `rust/crates/aisrp-api/src/tests.rs` | 240 |  |
| `rust/crates/aisrp-core/src/barcode_gs1.rs` | 210 | `QrPayloadKind`, `QrClassification`, `verify_mod10_gtin`, `parse_gs1_128`, `parse_gs1_digital_link`, `validate_barcode`, `classify_qr` |
| `rust/crates/aisrp-core/src/graph.rs` | 166 | `GraphTraversalHit`, `KnowledgeGraphStore`, `upsert_node`, `add_edge`, `promote_similarity_to_substitute`, `outgoing_edges`, `incoming_edges`, `traverse_bfs` |
| `rust/crates/aisrp-core/src/learning.rs` | 194 | `FeedbackIngestResult`, `OutboxBatchSummary`, `LearningEngine`, `bootstrap_default_models`, `record_feedback`, `register_model`, `rollback_model`, `SyncOutboxWorker` |
| `rust/crates/aisrp-core/src/lib.rs` | 216 | `Gs1ParsedData`, `BarcodeValidation`, `CatalogProduct`, `LabelAnalysis`, `normalize_text`, `extract_technical_attributes`, `trigram_similarity`, `cosine_similarity` |
| `rust/crates/aisrp-core/src/models.rs` | 217 | `ResolutionStatus`, `MatchStage`, `DuplicatePolicy`, `ScanSessionMode`, `ScanSessionState`, `VerificationStatus`, `RecognitionEvent`, `ProductIdentifier` |
| `rust/crates/aisrp-core/src/resolver.rs` | 210 | `ResolverIndex`, `resolve`, `semantic_search` |
| `rust/crates/aisrp-core/src/session.rs` | 214 | `EventOutcome`, `SessionProcessResult`, `ScanSessionEngine`, `create_session`, `apply_event`, `upsert_item`, `complete_session` |
| `rust/crates/aisrp-core/src/tests.rs` | 259 |  |
| `rust/crates/product-intelligence-api/src/handlers_gov.rs` | 158 | `CategoryProposalRequest`, `RollbackRequest`, `LearningStatusResponse`, `extract_role` |
| `rust/crates/product-intelligence-api/src/handlers.rs` | 90 | `BatchClassifyRequest` |
| `rust/crates/product-intelligence-api/src/main.rs` | 40 | `build_router` |
| `rust/crates/product-intelligence-api/src/state.rs` | 101 | `BatchJobRecord`, `AuditEventRecord`, `EngineState`, `bootstrap`, `append_audit`, `record_feedback` |
| `rust/crates/product-intelligence-core/src/classification.rs` | 149 | `classify_product` |
| `rust/crates/product-intelligence-core/src/discovery.rs` | 136 | `DiscoveredFamily`, `DuplicateCategoryAlert`, `CategoryVersionSnapshot`, `discover_product_families`, `detect_duplicate_categories`, `rollback_categories` |
| `rust/crates/product-intelligence-core/src/evaluation.rs` | 121 | `ScenarioCheckResult`, `EvaluationReport`, `run_evaluation_benchmark` |
| `rust/crates/product-intelligence-core/src/learning_graph.rs` | 116 | `KnowledgeStatus`, `FeedbackEvent`, `VerifiedExample`, `LearningMemory`, `record_feedback`, `verified_count`, `build_product_graph_edges` |
| `rust/crates/product-intelligence-core/src/lib.rs` | 25 |  |
| `rust/crates/product-intelligence-core/src/models.rs` | 181 | `ProductInput`, `ExtractedAttribute`, `ExtractedExpression`, `ProductAnalysis`, `ConfidenceBreakdown`, `DecisionAction`, `CategoryCandidateScore`, `ClassificationResult` |
| `rust/crates/product-intelligence-core/src/port_taxonomy.rs` | 65 | `ConfidenceBand`, `PortTaxonomyClassification`, `classify_port_pilates_item` |
| `rust/crates/product-intelligence-core/src/semantic.rs` | 68 | `EMBEDDING_DIM`, `compute_embedding`, `cosine_similarity`, `lexical_overlap`, `hybrid_similarity` |
| `rust/crates/product-intelligence-core/src/terminology.rs` | 106 | `TermEntry`, `COMPOUND_TERMS`, `IDENTITY_TERMS`, `normalize_text`, `default_taxonomy` |
| `rust/crates/product-intelligence-core/src/tests.rs` | 89 |  |
| `rust/crates/product-intelligence-core/src/understanding.rs` | 185 | `detect_language`, `analyze_product` |
| `rust/crates/siparis-cli/src/arch_check.rs` | 175 | `SizeRule`, `classify_file`, `count_effective_lines`, `run` |
| `rust/crates/siparis-cli/src/arch_graph.rs` | 171 | `normalize_path`, `extract_relative_imports`, `build_import_graph`, `detect_cycles`, `detect_boundary_violations` |
| `rust/crates/siparis-cli/src/audit.rs` | 84 | `run` |
| `rust/crates/siparis-cli/src/index_check.rs` | 153 | `run` |
| `rust/crates/siparis-cli/src/index_query_catalog.rs` | 193 | `query_deps`, `query_impact`, `query_db`, `query_api`, `query_tests` |
| `rust/crates/siparis-cli/src/index_query.rs` | 179 | `load_index`, `matches_term`, `run` |
| `rust/crates/siparis-cli/src/json_mini.rs` | 213 | `JsonValue`, `as_str`, `as_f64`, `as_array`, `as_object`, `get`, `get_str`, `get_u64` |
| `rust/crates/siparis-cli/src/main.rs` | 54 |  |
| `rust/crates/siparis-cli/src/sha256.rs` | 89 | `digest_hex`, `short_sha256` |
| `rust/crates/siparis-cli/src/tests.rs` | 32 |  |
| `rust/crates/siparis-domain/src/csv_fields.rs` | 115 | `SHIPMENT_OPEN`, `SHIPMENT_PREPARING`, `SHIPMENT_DISPATCHED`, `SHIPMENT_DELIVERED`, `detect_csv_delimiter`, `count_csv_fields`, `is_international_address`, `classify_shipment_delivery_status` |
| `rust/crates/siparis-domain/src/currency.rs` | 142 | `USD_TO_TRY`, `EUR_TO_TRY`, `LOCALE_AUTO`, `LOCALE_TR`, `LOCALE_EN`, `convert_to_try`, `parse_localized_number`, `parse_safe_number` |
| `rust/crates/siparis-domain/src/financial.rs` | 99 | `ItemFinancials`, `BatchFinancialSummary`, `compute_item_financials`, `compute_batch_financials` |
| `rust/crates/siparis-domain/src/inventory.rs` | 99 | `compute_inventory_valuation`, `compute_consumption_forecast`, `compute_trend_heights`, `compute_recommended_reorder_qty`, `compute_auto_reorder_batch` |
| `rust/crates/siparis-domain/src/lib.rs` | 18 |  |
| `rust/crates/siparis-domain/src/order_status.rs` | 116 | `STATUS_OPEN`, `STATUS_PARTIAL`, `STATUS_COMPLETED`, `STATUS_CANCELLED`, `classify_order_status`, `compute_order_fulfillment_pct`, `compute_aggregate_fulfillment_ratio` |
| `rust/crates/siparis-domain/src/purchasing.rs` | 74 | `find_cheapest_quote_index`, `select_best_single_supplier` |
| `rust/crates/siparis-domain/src/reconciliation.rs` | 139 | `ReconciliationSummary`, `MutabakatResult`, `CariReportingSummary`, `compute_running_balances`, `compute_mutabakat`, `compute_cari_reporting_summary` |
| `rust/crates/siparis-domain/src/search.rs` | 128 | `fold_turkish`, `normalize_turkish_string`, `score_match`, `clean_turkish_mojibake` |
| `rust/crates/siparis-domain/src/tests_core.rs` | 106 |  |
| `rust/crates/siparis-domain/src/tests_extended.rs` | 107 |  |
| `rust/crates/siparis-domain/src/text_tools.rs` | 177 | `TextStats`, `MODE_UPPERCASE`, `MODE_LOWERCASE`, `MODE_TITLECASE`, `MODE_TRIM_LINES`, `MODE_SORT_LINES`, `MODE_REVERSE`, `MODE_SLUGIFY` |
| `rust/crates/siparis-domain/src/vendor_kpi.rs` | 117 | `VendorPortfolioSummary`, `compute_otif_score`, `compute_avg_delay`, `classify_vendor_grade`, `compute_vendor_portfolio_summary` |
| `rust/crates/siparis-wasm/src/ffi_aisrp_match.rs` | 132 | `wasm_aisrp_extract_sku`, `wasm_aisrp_score_name`, `wasm_aisrp_validate_barcode_json`, `wasm_aisrp_classify_qr_json`, `wasm_aisrp_analyze_label_json` |
| `rust/crates/siparis-wasm/src/ffi_aisrp.rs` | 185 | `wasm_analyze_image_quality`, `wasm_enhance_rgba_frame`, `wasm_compute_otsu_threshold`, `wasm_validate_gtin_checksum` |
| `rust/crates/siparis-wasm/src/ffi_analytics.rs` | 221 | `wasm_compute_batch_financials`, `wasm_compute_fulfillment_pct`, `wasm_classify_order_status`, `wasm_compute_aggregate_fulfillment_ratio`, `wasm_compute_trend_heights`, `wasm_compute_recommended_reorder_qty`, `wasm_compute_auto_reorder_batch`, `wasm_compute_cari_reporting_summary` |
| `rust/crates/siparis-wasm/src/ffi_intelligence.rs` | 73 | `wasm_pi_result_ptr`, `wasm_pi_result_len`, `wasm_pi_analyze_product`, `wasm_pi_classify_product`, `wasm_pi_run_evaluation` |
| `rust/crates/siparis-wasm/src/ffi_text.rs` | 131 | `wasm_result_ptr`, `wasm_result_len`, `wasm_clean_turkish_mojibake`, `wasm_normalize_turkish`, `wasm_turkish_text_transform`, `wasm_compute_text_stats`, `wasm_cari_abbreviation`, `wasm_classify_shipment_status` |
| `rust/crates/siparis-wasm/src/lib.rs` | 227 | `wasm_alloc`, `wasm_dealloc`, `wasm_convert_to_try`, `wasm_parse_safe_number`, `wasm_compute_item_net_payable`, `wasm_compute_item_total_with_vat`, `wasm_inventory_valuation`, `wasm_forecast_month` |
| `rust/crates/siparis-wasm/src/tests.rs` | 110 |  |

See [RUST_INTEGRATION.md](./graphs/RUST_INTEGRATION.md).
