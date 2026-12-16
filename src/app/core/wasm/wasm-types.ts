/**
 * Shared TypeScript contracts for siparis_engine.wasm C-ABI exports and bridge results.
 */

export interface SiparisWasmExports {
  memory: WebAssembly.Memory;
  wasm_alloc(len: number): number;
  wasm_dealloc(ptr: number, len: number): void;
  wasm_convert_to_try(amount: number, currencyCode: number): number;
  wasm_compute_item_net_payable(
    qty: number,
    price: number,
    disc: number,
    vat: number,
    vatIncl: number,
    tNum: number,
    tDen: number
  ): number;
  wasm_compute_item_total_with_vat(qty: number, price: number, disc: number, vat: number, vatIncl: number): number;
  wasm_compute_otif_score(onTime: number, inFull: number, totalDeliv: number, totalItems: number): number;
  wasm_compute_avg_delay(delayedDaysSum: number, totalDeliveries: number, onTimeDeliveries: number): number;
  wasm_compute_vendor_grade(otifScore: number): number;
  wasm_forecast_month(m0: number, m1: number, m2: number, step: number): number;
  wasm_inventory_valuation(qtyPtr: number, pricePtr: number, len: number): number;
  wasm_parse_safe_number(ptr: number, len: number, fallback: number): number;
  wasm_score_turkish_match(hayPtr: number, hayLen: number, qPtr: number, qLen: number): number;
  wasm_compute_running_balances(amtPtr: number, dirPtr: number, outPtr: number, sumPtr: number, len: number): number;
  wasm_mutabakat_diff(ourBalance: number, supplierBalance: number): number;
  wasm_is_mutabakat_matched(ourBalance: number, supplierBalance: number): number;
  wasm_detect_csv_delimiter(ptr: number, len: number): number;
  wasm_count_csv_fields(ptr: number, len: number, delimiter: number): number;
  wasm_compute_batch_financials(packedPtr: number, itemCount: number, outPtr: number): number;
  wasm_compute_fulfillment_pct(orderedPtr: number, receivedPtr: number, len: number): number;
  wasm_classify_order_status(
    cancelled: number,
    isClosed: number,
    markedCompleted: number,
    orderedPtr: number,
    receivedPtr: number,
    len: number
  ): number;
  wasm_compute_aggregate_fulfillment_ratio(orderedPtr: number, receivedPtr: number, len: number): number;
  wasm_compute_trend_heights(quantitiesPtr: number, outPtr: number, len: number): number;
  wasm_compute_recommended_reorder_qty(currentStock: number, safetyStock: number): number;
  wasm_compute_auto_reorder_batch(packedPtr: number, skuCount: number, outPtr: number): number;
  wasm_compute_cari_reporting_summary(
    debitsPtr: number,
    creditsPtr: number,
    flagsPtr: number,
    len: number,
    outPtr: number
  ): number;
  wasm_compute_vendor_summary(
    otifsPtr: number,
    delaysPtr: number,
    spendsPtr: number,
    len: number,
    outPtr: number
  ): number;
  wasm_select_best_single_supplier(
    qtysPtr: number,
    fallbacksPtr: number,
    matrixPtr: number,
    itemCount: number,
    supplierCount: number
  ): number;
  wasm_result_ptr(): number;
  wasm_result_len(): number;
  wasm_clean_turkish_mojibake(ptr: number, len: number): number;
  wasm_normalize_turkish(ptr: number, len: number): number;
  wasm_turkish_text_transform(ptr: number, len: number, mode: number): number;
  wasm_compute_text_stats(ptr: number, len: number, outPtr: number): void;
  wasm_cari_abbreviation(ptr: number, len: number): number;
  wasm_classify_shipment_status(ptr: number, len: number): number;
  wasm_is_international_address(ptr: number, len: number): number;
  wasm_analyze_image_quality(rgbaPtr: number, width: number, height: number, outPtr: number): number;
  wasm_enhance_rgba_frame(rgbaPtr: number, width: number, height: number, mode: number): number;
  wasm_compute_otsu_threshold(rgbaPtr: number, pixelCount: number): number;
  wasm_validate_gtin_checksum(digitsPtr: number, len: number): number;
  wasm_aisrp_extract_sku(ptr: number, len: number): number;
  wasm_aisrp_score_name(qPtr: number, qLen: number, pPtr: number, pLen: number): number;
  wasm_aisrp_validate_barcode_json(ptr: number, len: number): number;
  wasm_aisrp_classify_qr_json(ptr: number, len: number): number;
  wasm_aisrp_analyze_label_json(ptr: number, len: number): number;
}

export interface WasmReconciliationResult {
  runningBalances: number[];
  totalBalance: number;
  totalCredit: number;
  totalDebit: number;
}

export interface WasmBatchFinancialResult {
  totalSubtotal: number;
  totalVat: number;
  totalWithVat: number;
  totalTevkifat: number;
  totalNetPayable: number;
}

export interface WasmCariReportingResult {
  totalDebit: number;
  totalCredit: number;
  netBalance: number;
  overdueCount: number;
  upcomingCount: number;
  overdueTotal: number;
  upcomingTotal: number;
}

export interface WasmVendorPortfolioResult {
  totalCount: number;
  avgOtif: number;
  avgDelay: number;
  totalSpend: number;
  dependencyRatio: number;
  lowPerfCount: number;
}
