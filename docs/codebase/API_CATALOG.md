# API & Integration Catalog

> **Architecture Note:** This application is a client-side Angular SPA backed directly by Firebase Cloud Firestore and a local Rust/WASM compute engine. There is no custom HTTP backend server.

## Rust / WASM FFI Exports (50)
| Export Symbol | File | Lines | Signature |
|---|---|---|---|
| `wasm_aisrp_extract_sku` | `rust/crates/siparis-wasm/src/ffi_aisrp_match.rs` | L43-L52 | `pub unsafe extern "C" fn wasm_aisrp_extract_sku(ptr: *const u8, len: usize) -> usize` |
| `wasm_aisrp_score_name` | `rust/crates/siparis-wasm/src/ffi_aisrp_match.rs` | L59-L108 | `pub unsafe extern "C" fn wasm_aisrp_score_name( q_ptr: *const u8, q_len: usize, p_ptr: *const u8, p_len: usize, ) -> u32` |
| `wasm_aisrp_validate_barcode_json` | `rust/crates/siparis-wasm/src/ffi_aisrp_match.rs` | L115-L118 | `pub unsafe extern "C" fn wasm_aisrp_validate_barcode_json(ptr: *const u8, len: usize) -> usize` |
| `wasm_aisrp_classify_qr_json` | `rust/crates/siparis-wasm/src/ffi_aisrp_match.rs` | L125-L128 | `pub unsafe extern "C" fn wasm_aisrp_classify_qr_json(ptr: *const u8, len: usize) -> usize` |
| `wasm_aisrp_analyze_label_json` | `rust/crates/siparis-wasm/src/ffi_aisrp_match.rs` | L135-L138 | `pub unsafe extern "C" fn wasm_aisrp_analyze_label_json(ptr: *const u8, len: usize) -> usize` |
| `wasm_analyze_image_quality` | `rust/crates/siparis-wasm/src/ffi_aisrp.rs` | L54-L85 | `pub unsafe extern "C" fn wasm_analyze_image_quality( rgba_ptr: *const u8, width: usize, height: usize, out_ptr: *mut f64, ) -> u32` |
| `wasm_enhance_rgba_frame` | `rust/crates/siparis-wasm/src/ffi_aisrp.rs` | L92-L146 | `pub unsafe extern "C" fn wasm_enhance_rgba_frame( rgba_ptr: *mut u8, width: usize, height: usize, mode: u32, ) -> u32` |
| `wasm_compute_otsu_threshold` | `rust/crates/siparis-wasm/src/ffi_aisrp.rs` | L153-L188 | `pub unsafe extern "C" fn wasm_compute_otsu_threshold( rgba_ptr: *const u8, pixel_count: usize, ) -> u32` |
| `wasm_validate_gtin_checksum` | `rust/crates/siparis-wasm/src/ffi_aisrp.rs` | L195-L210 | `pub unsafe extern "C" fn wasm_validate_gtin_checksum(digits_ptr: *const u8, len: usize) -> u32` |
| `wasm_compute_batch_financials` | `rust/crates/siparis-wasm/src/ffi_analytics.rs` | L8-L25 | `pub unsafe extern "C" fn wasm_compute_batch_financials( packed_ptr: *const f64, item_count: usize, out_ptr: *mut f64, ) -> u32` |
| `wasm_compute_fulfillment_pct` | `rust/crates/siparis-wasm/src/ffi_analytics.rs` | L30-L42 | `pub unsafe extern "C" fn wasm_compute_fulfillment_pct( ordered_ptr: *const f64, received_ptr: *const f64, len: usize, ) -> u32` |
| `wasm_classify_order_status` | `rust/crates/siparis-wasm/src/ffi_analytics.rs` | L47-L70 | `pub unsafe extern "C" fn wasm_classify_order_status( cancelled: u32, is_closed: u32, marked_completed: u32, ordered_ptr: *const f64, received_ptr: *const f64, len: usize, ) -> u32` |
| `wasm_compute_aggregate_fulfillment_ratio` | `rust/crates/siparis-wasm/src/ffi_analytics.rs` | L75-L87 | `pub unsafe extern "C" fn wasm_compute_aggregate_fulfillment_ratio( ordered_ptr: *const f64, received_ptr: *const f64, len: usize, ) -> u32` |
| `wasm_compute_trend_heights` | `rust/crates/siparis-wasm/src/ffi_analytics.rs` | L92-L104 | `pub unsafe extern "C" fn wasm_compute_trend_heights( quantities_ptr: *const f64, out_ptr: *mut u32, len: usize, ) -> usize` |
| `wasm_compute_recommended_reorder_qty` | `rust/crates/siparis-wasm/src/ffi_analytics.rs` | L107-L112 | `pub extern "C" fn wasm_compute_recommended_reorder_qty( current_stock: f64, safety_stock: f64, ) -> f64` |
| `wasm_compute_auto_reorder_batch` | `rust/crates/siparis-wasm/src/ffi_analytics.rs` | L117-L129 | `pub unsafe extern "C" fn wasm_compute_auto_reorder_batch( packed_ptr: *const f64, sku_count: usize, out_ptr: *mut f64, ) -> usize` |
| `wasm_compute_cari_reporting_summary` | `rust/crates/siparis-wasm/src/ffi_analytics.rs` | L134-L158 | `pub unsafe extern "C" fn wasm_compute_cari_reporting_summary( debits_ptr: *const f64, credits_ptr: *const f64, flags_ptr: *const u8, len: usize, out_ptr: *mut f64, ) -> u32` |
| `wasm_compute_vendor_summary` | `rust/crates/siparis-wasm/src/ffi_analytics.rs` | L163-L191 | `pub unsafe extern "C" fn wasm_compute_vendor_summary( otifs_ptr: *const f64, delays_ptr: *const f64, spends_ptr: *const f64, len: usize, out_ptr: *mut f64, ) -> u32` |
| `wasm_select_best_single_supplier` | `rust/crates/siparis-wasm/src/ffi_analytics.rs` | L196-L220 | `pub unsafe extern "C" fn wasm_select_best_single_supplier( qtys_ptr: *const f64, fallbacks_ptr: *const f64, matrix_ptr: *const f64, item_count: usize, supplier_count: usize, ) -> i` |
| `wasm_pi_result_ptr` | `rust/crates/siparis-wasm/src/ffi_intelligence.rs` | L26-L28 | `pub extern "C" fn wasm_pi_result_ptr() -> *const u8` |
| `wasm_pi_result_len` | `rust/crates/siparis-wasm/src/ffi_intelligence.rs` | L31-L33 | `pub extern "C" fn wasm_pi_result_len() -> usize` |
| `wasm_pi_analyze_product` | `rust/crates/siparis-wasm/src/ffi_intelligence.rs` | L45-L53 | `pub unsafe extern "C" fn wasm_pi_analyze_product(ptr: *const u8, len: usize) -> usize` |
| `wasm_pi_classify_product` | `rust/crates/siparis-wasm/src/ffi_intelligence.rs` | L58-L68 | `pub unsafe extern "C" fn wasm_pi_classify_product(ptr: *const u8, len: usize) -> usize` |
| `wasm_pi_run_evaluation` | `rust/crates/siparis-wasm/src/ffi_intelligence.rs` | L71-L74 | `pub extern "C" fn wasm_pi_run_evaluation() -> usize` |
| `wasm_result_ptr` | `rust/crates/siparis-wasm/src/ffi_text.rs` | L22-L24 | `pub extern "C" fn wasm_result_ptr() -> *const u8` |
| `wasm_result_len` | `rust/crates/siparis-wasm/src/ffi_text.rs` | L27-L29 | `pub extern "C" fn wasm_result_len() -> usize` |
| `wasm_clean_turkish_mojibake` | `rust/crates/siparis-wasm/src/ffi_text.rs` | L41-L45 | `pub unsafe extern "C" fn wasm_clean_turkish_mojibake(ptr: *const u8, len: usize) -> usize` |
| `wasm_normalize_turkish` | `rust/crates/siparis-wasm/src/ffi_text.rs` | L50-L54 | `pub unsafe extern "C" fn wasm_normalize_turkish(ptr: *const u8, len: usize) -> usize` |
| `wasm_turkish_text_transform` | `rust/crates/siparis-wasm/src/ffi_text.rs` | L59-L68 | `pub unsafe extern "C" fn wasm_turkish_text_transform( ptr: *const u8, len: usize, mode: u32, ) -> usize` |
| `wasm_compute_text_stats` | `rust/crates/siparis-wasm/src/ffi_text.rs` | L73-L82 | `pub unsafe extern "C" fn wasm_compute_text_stats(ptr: *const u8, len: usize, out_ptr: *mut u32)` |
| `wasm_cari_abbreviation` | `rust/crates/siparis-wasm/src/ffi_text.rs` | L87-L91 | `pub unsafe extern "C" fn wasm_cari_abbreviation(ptr: *const u8, len: usize) -> usize` |
| `wasm_classify_shipment_status` | `rust/crates/siparis-wasm/src/ffi_text.rs` | L96-L98 | `pub unsafe extern "C" fn wasm_classify_shipment_status(ptr: *const u8, len: usize) -> u32` |
| `wasm_is_international_address` | `rust/crates/siparis-wasm/src/ffi_text.rs` | L103-L107 | `pub unsafe extern "C" fn wasm_is_international_address(ptr: *const u8, len: usize) -> u32` |
| `wasm_detect_csv_delimiter` | `rust/crates/siparis-wasm/src/ffi_text.rs` | L112-L117 | `pub unsafe extern "C" fn wasm_detect_csv_delimiter(ptr: *const u8, len: usize) -> u32` |
| `wasm_count_csv_fields` | `rust/crates/siparis-wasm/src/ffi_text.rs` | L122-L130 | `pub unsafe extern "C" fn wasm_count_csv_fields(ptr: *const u8, len: usize, delimiter: u32) -> u32` |
| `wasm_alloc` | `rust/crates/siparis-wasm/src/lib.rs` | L23-L30 | `pub extern "C" fn wasm_alloc(len: usize) -> *mut u8` |
| `wasm_dealloc` | `rust/crates/siparis-wasm/src/lib.rs` | L37-L45 | `pub unsafe extern "C" fn wasm_dealloc(ptr: *mut u8, len: usize)` |
| `wasm_convert_to_try` | `rust/crates/siparis-wasm/src/lib.rs` | L48-L50 | `pub extern "C" fn wasm_convert_to_try(amount: f64, currency_code: u32) -> f64` |
| `wasm_parse_safe_number` | `rust/crates/siparis-wasm/src/lib.rs` | L55-L64 | `pub unsafe extern "C" fn wasm_parse_safe_number(ptr: *const u8, len: usize, fallback: f64) -> f64` |
| `wasm_compute_item_net_payable` | `rust/crates/siparis-wasm/src/lib.rs` | L67-L86 | `pub extern "C" fn wasm_compute_item_net_payable( quantity: f64, unit_price: f64, discount_rate: f64, vat_rate: f64, vat_including: u32, tevkifat_num: f64, tevkifat_den: f64, ) -> f` |
| `wasm_compute_item_total_with_vat` | `rust/crates/siparis-wasm/src/lib.rs` | L89-L106 | `pub extern "C" fn wasm_compute_item_total_with_vat( quantity: f64, unit_price: f64, discount_rate: f64, vat_rate: f64, vat_including: u32, ) -> f64` |
| `wasm_inventory_valuation` | `rust/crates/siparis-wasm/src/lib.rs` | L111-L122 | `pub unsafe extern "C" fn wasm_inventory_valuation( qty_ptr: *const f64, price_ptr: *const f64, len: usize, ) -> f64` |
| `wasm_forecast_month` | `rust/crates/siparis-wasm/src/lib.rs` | L125-L137 | `pub extern "C" fn wasm_forecast_month(m0: f64, m1: f64, m2: f64, step: u32) -> f64` |
| `wasm_compute_otif_score` | `rust/crates/siparis-wasm/src/lib.rs` | L140-L147 | `pub extern "C" fn wasm_compute_otif_score( on_time: u32, in_full: u32, total_deliveries: u32, total_items: u32, ) -> u32` |
| `wasm_compute_avg_delay` | `rust/crates/siparis-wasm/src/lib.rs` | L150-L160 | `pub extern "C" fn wasm_compute_avg_delay( delayed_days_sum: i32, total_deliveries: u32, on_time_deliveries: u32, ) -> i32` |
| `wasm_compute_vendor_grade` | `rust/crates/siparis-wasm/src/lib.rs` | L163-L165 | `pub extern "C" fn wasm_compute_vendor_grade(otif_score: u32) -> u32` |
| `wasm_score_turkish_match` | `rust/crates/siparis-wasm/src/lib.rs` | L170-L185 | `pub unsafe extern "C" fn wasm_score_turkish_match( haystack_ptr: *const u8, haystack_len: usize, query_ptr: *const u8, query_len: usize, ) -> u32` |
| `wasm_compute_running_balances` | `rust/crates/siparis-wasm/src/lib.rs` | L190-L213 | `pub unsafe extern "C" fn wasm_compute_running_balances( amounts_ptr: *const f64, dirs_ptr: *const u8, out_balances_ptr: *mut f64, out_summary_ptr: *mut f64, len: usize, ) -> u32` |
| `wasm_mutabakat_diff` | `rust/crates/siparis-wasm/src/lib.rs` | L216-L218 | `pub extern "C" fn wasm_mutabakat_diff(our_balance: f64, supplier_balance: f64) -> f64` |
| `wasm_is_mutabakat_matched` | `rust/crates/siparis-wasm/src/lib.rs` | L221-L226 | `pub extern "C" fn wasm_is_mutabakat_matched(our_balance: f64, supplier_balance: f64) -> u32` |

## Firestore Data Streams & Mutations (80 methods on `Db`)
- `Db.initData` (`src/app/core/database/db.service.ts`:L41)
- `Db.ensureGroupLoaded` (`src/app/core/database/db.service.ts`:L48)
- `Db.ensureAllLoaded` (`src/app/core/database/db.service.ts`:L49)
- `Db.ensureCollectionsLoaded` (`src/app/core/database/db.service.ts`:L51)
- `Db.loadMore` (`src/app/core/database/db.service.ts`:L80)
- `Db.destroyListeners` (`src/app/core/database/db.service.ts`:L98)
- `Db.setCollectionError` (`src/app/core/database/db.service.ts`:L110)
- `Db.clearCollection` (`src/app/core/database/db.service.ts`:L121)
- `Db.clearAllData` (`src/app/core/database/db.service.ts`:L122)
- `Db.commitAtomic` (`src/app/core/database/db.service.ts`:L123)
- `Db.getCariler` (`src/app/core/database/db.service.ts`:L126)
- `Db.getSiparisler` (`src/app/core/database/db.service.ts`:L127)
- `Db.getStoklar` (`src/app/core/database/db.service.ts`:L128)
- `Db.getPlannedOrders` (`src/app/core/database/db.service.ts`:L129)
- `Db.getTalepler` (`src/app/core/database/db.service.ts`:L130)
- `Db.getCariHareketleri` (`src/app/core/database/db.service.ts`:L131)
- `Db.getFasonIsler` (`src/app/core/database/db.service.ts`:L132)
- `Db.getMutabakatlar` (`src/app/core/database/db.service.ts`:L133)
- `Db.getStokHareketleri` (`src/app/core/database/db.service.ts`:L134)
- `Db.getStokSayimRaporlar` (`src/app/core/database/db.service.ts`:L135)
- `Db.getCariFasonFiyatlar` (`src/app/core/database/db.service.ts`:L136)
- `Db.getJobShipments` (`src/app/core/database/db.service.ts`:L137)
- `Db.getSablonlar` (`src/app/core/database/db.service.ts`:L138)
- `Db.getNotebooks` (`src/app/core/database/db.service.ts`:L139)
- `Db.getNotes` (`src/app/core/database/db.service.ts`:L140)
- `Db.getTodos` (`src/app/core/database/db.service.ts`:L141)
- `Db.getEvents` (`src/app/core/database/db.service.ts`:L142)
- `Db.getReminders` (`src/app/core/database/db.service.ts`:L143)
- `Db.getBookmarks` (`src/app/core/database/db.service.ts`:L144)
- `Db.saveCari` (`src/app/core/database/db.service.ts`:L147)
- `Db.saveSiparis` (`src/app/core/database/db.service.ts`:L148)
- `Db.saveStok` (`src/app/core/database/db.service.ts`:L149)
- `Db.savePlannedOrder` (`src/app/core/database/db.service.ts`:L150)
- `Db.saveTalep` (`src/app/core/database/db.service.ts`:L151)
- `Db.saveCariHareketi` (`src/app/core/database/db.service.ts`:L152)
- `Db.saveFasonIs` (`src/app/core/database/db.service.ts`:L153)
- `Db.saveMutabakat` (`src/app/core/database/db.service.ts`:L154)
- `Db.saveStokHareketi` (`src/app/core/database/db.service.ts`:L155)
- `Db.saveStokSayimRapor` (`src/app/core/database/db.service.ts`:L156)
- `Db.saveCariFasonFiyat` (`src/app/core/database/db.service.ts`:L157)
- `Db.saveJobShipment` (`src/app/core/database/db.service.ts`:L158)
- `Db.saveSablon` (`src/app/core/database/db.service.ts`:L159)
- `Db.saveNotebook` (`src/app/core/database/db.service.ts`:L160)
- `Db.saveNote` (`src/app/core/database/db.service.ts`:L161)
- `Db.saveTodo` (`src/app/core/database/db.service.ts`:L162)
- `Db.saveEvent` (`src/app/core/database/db.service.ts`:L163)
- `Db.saveReminder` (`src/app/core/database/db.service.ts`:L164)
- `Db.saveBookmark` (`src/app/core/database/db.service.ts`:L165)
- `Db.saveCariler` (`src/app/core/database/db.service.ts`:L168)
- `Db.saveSiparisler` (`src/app/core/database/db.service.ts`:L169)
- `Db.saveStoklar` (`src/app/core/database/db.service.ts`:L170)
- `Db.savePlannedOrders` (`src/app/core/database/db.service.ts`:L171)
- `Db.saveTalepler` (`src/app/core/database/db.service.ts`:L172)
- `Db.saveFasonIsler` (`src/app/core/database/db.service.ts`:L173)
- `Db.saveCariHareketleri` (`src/app/core/database/db.service.ts`:L174)
- `Db.saveMutabakatlar` (`src/app/core/database/db.service.ts`:L175)
- `Db.saveStokHareketleri` (`src/app/core/database/db.service.ts`:L176)
- `Db.saveCariFasonFiyatlar` (`src/app/core/database/db.service.ts`:L177)
- `Db.saveJobShipments` (`src/app/core/database/db.service.ts`:L178)
- `Db.deleteCari` (`src/app/core/database/db.service.ts`:L180)
- `Db.deleteSiparis` (`src/app/core/database/db.service.ts`:L181)
- `Db.deleteSiparisler` (`src/app/core/database/db.service.ts`:L182)
- `Db.deleteStok` (`src/app/core/database/db.service.ts`:L183)
- `Db.deleteStoklar` (`src/app/core/database/db.service.ts`:L184)
- `Db.deletePlannedOrder` (`src/app/core/database/db.service.ts`:L185)
- `Db.deleteTalep` (`src/app/core/database/db.service.ts`:L186)
- `Db.deleteTalepler` (`src/app/core/database/db.service.ts`:L187)
- `Db.deleteCariHareketi` (`src/app/core/database/db.service.ts`:L188)
- `Db.deleteFasonIs` (`src/app/core/database/db.service.ts`:L189)
- `Db.deleteMutabakat` (`src/app/core/database/db.service.ts`:L190)
- `Db.deleteStokHareketi` (`src/app/core/database/db.service.ts`:L191)
- `Db.deleteCariFasonFiyat` (`src/app/core/database/db.service.ts`:L192)
- `Db.deleteJobShipment` (`src/app/core/database/db.service.ts`:L193)
- `Db.deleteSablon` (`src/app/core/database/db.service.ts`:L194)
- `Db.deleteNotebook` (`src/app/core/database/db.service.ts`:L195)
- `Db.deleteNote` (`src/app/core/database/db.service.ts`:L196)
- `Db.deleteTodo` (`src/app/core/database/db.service.ts`:L197)
- `Db.deleteEvent` (`src/app/core/database/db.service.ts`:L198)
- `Db.deleteReminder` (`src/app/core/database/db.service.ts`:L199)
- `Db.deleteBookmark` (`src/app/core/database/db.service.ts`:L200)

## External HTTP / Fetch Calls (7)
- `scripts/verify-firestore-emulator.mjs`:L8 — `fetch(`${BASE}${path}`)`
- `src/app/core/pdf/pdf-font.utils.ts`:L28 — `fetch(url)`
- `src/app/core/wasm/wasm-engine.ts`:L35 — `fetch(wasmUrl)`
- `src/app/features/ai-assistant/engines/ai-backend-client.utils.ts`:L31 — `fetch(`${base}${path}`)`
- `src/app/features/ai-assistant/engines/ai-sse-client.utils.ts`:L28 — `fetch(url)`
- `src/app/features/ai-assistant/engines/ai-sse-client.utils.ts`:L67 — `fetch(url)`
- `src/app/features/ai-assistant/engines/repo-tree-knowledge.utils.ts`:L58 — `fetch(url)`
