//! Vectorized batch financial, order status, inventory reorder, Cari, and purchasing WASM FFI exports.

use std::slice;

/// # Safety
/// `packed_ptr` must point to `item_count * 7` readable `f64`s; `out_ptr` to 5 writable `f64`s.
#[no_mangle]
pub unsafe extern "C" fn wasm_compute_batch_financials(
    packed_ptr: *const f64,
    item_count: usize,
    out_ptr: *mut f64,
) -> u32 {
    if packed_ptr.is_null() || out_ptr.is_null() {
        return 0;
    }
    let packed = slice::from_raw_parts(packed_ptr, item_count * 7);
    let summary = siparis_domain::financial::compute_batch_financials(packed);
    let out = slice::from_raw_parts_mut(out_ptr, 5);
    out[0] = summary.total_subtotal;
    out[1] = summary.total_vat;
    out[2] = summary.total_with_vat;
    out[3] = summary.total_tevkifat;
    out[4] = summary.total_net_payable;
    1
}

/// # Safety
/// `ordered_ptr` and `received_ptr` must each point to `len` readable `f64`s.
#[no_mangle]
pub unsafe extern "C" fn wasm_compute_fulfillment_pct(
    ordered_ptr: *const f64,
    received_ptr: *const f64,
    len: usize,
) -> u32 {
    if ordered_ptr.is_null() || received_ptr.is_null() || len == 0 {
        return 0;
    }
    siparis_domain::order_status::compute_order_fulfillment_pct(
        slice::from_raw_parts(ordered_ptr, len),
        slice::from_raw_parts(received_ptr, len),
    )
}

/// # Safety
/// `ordered_ptr` and `received_ptr` must each point to `len` readable `f64`s when `len > 0`.
#[no_mangle]
pub unsafe extern "C" fn wasm_classify_order_status(
    cancelled: u32,
    is_closed: u32,
    marked_completed: u32,
    ordered_ptr: *const f64,
    received_ptr: *const f64,
    len: usize,
) -> u32 {
    let (ordered, received) = if ordered_ptr.is_null() || received_ptr.is_null() || len == 0 {
        (&[][..], &[][..])
    } else {
        (
            slice::from_raw_parts(ordered_ptr, len),
            slice::from_raw_parts(received_ptr, len),
        )
    };
    siparis_domain::order_status::classify_order_status(
        cancelled != 0,
        is_closed != 0,
        marked_completed != 0,
        ordered,
        received,
    )
}

/// # Safety
/// `ordered_ptr` and `received_ptr` must each point to `len` readable `f64`s.
#[no_mangle]
pub unsafe extern "C" fn wasm_compute_aggregate_fulfillment_ratio(
    ordered_ptr: *const f64,
    received_ptr: *const f64,
    len: usize,
) -> u32 {
    if ordered_ptr.is_null() || received_ptr.is_null() || len == 0 {
        return 100;
    }
    siparis_domain::order_status::compute_aggregate_fulfillment_ratio(
        slice::from_raw_parts(ordered_ptr, len),
        slice::from_raw_parts(received_ptr, len),
    )
}

/// # Safety
/// `quantities_ptr` (`len` `f64`s) and `out_ptr` (`len` `u32`s) must be valid pointers.
#[no_mangle]
pub unsafe extern "C" fn wasm_compute_trend_heights(
    quantities_ptr: *const f64,
    out_ptr: *mut u32,
    len: usize,
) -> usize {
    if quantities_ptr.is_null() || out_ptr.is_null() || len == 0 {
        return 0;
    }
    siparis_domain::inventory::compute_trend_heights(
        slice::from_raw_parts(quantities_ptr, len),
        slice::from_raw_parts_mut(out_ptr, len),
    )
}

#[no_mangle]
pub extern "C" fn wasm_compute_recommended_reorder_qty(
    current_stock: f64,
    safety_stock: f64,
) -> f64 {
    siparis_domain::inventory::compute_recommended_reorder_qty(current_stock, safety_stock)
}

/// # Safety
/// `packed_ptr` must point to `sku_count * 5` `f64`s; `out_ptr` to `sku_count * 2` `f64`s.
#[no_mangle]
pub unsafe extern "C" fn wasm_compute_auto_reorder_batch(
    packed_ptr: *const f64,
    sku_count: usize,
    out_ptr: *mut f64,
) -> usize {
    if packed_ptr.is_null() || out_ptr.is_null() || sku_count == 0 {
        return 0;
    }
    siparis_domain::inventory::compute_auto_reorder_batch(
        slice::from_raw_parts(packed_ptr, sku_count * 5),
        slice::from_raw_parts_mut(out_ptr, sku_count * 2),
    )
}

/// # Safety
/// `debits_ptr`, `credits_ptr`, `flags_ptr` must have `len` elements; `out_ptr` 7 `f64`s.
#[no_mangle]
pub unsafe extern "C" fn wasm_compute_cari_reporting_summary(
    debits_ptr: *const f64,
    credits_ptr: *const f64,
    flags_ptr: *const u8,
    len: usize,
    out_ptr: *mut f64,
) -> u32 {
    if debits_ptr.is_null() || credits_ptr.is_null() || flags_ptr.is_null() || out_ptr.is_null() {
        return 0;
    }
    let summary = siparis_domain::reconciliation::compute_cari_reporting_summary(
        slice::from_raw_parts(debits_ptr, len),
        slice::from_raw_parts(credits_ptr, len),
        slice::from_raw_parts(flags_ptr, len),
    );
    let out = slice::from_raw_parts_mut(out_ptr, 7);
    out[0] = summary.total_debit;
    out[1] = summary.total_credit;
    out[2] = summary.net_balance;
    out[3] = summary.overdue_count as f64;
    out[4] = summary.upcoming_count as f64;
    out[5] = summary.overdue_total;
    out[6] = summary.upcoming_total;
    1
}

/// # Safety
/// `otifs_ptr`, `delays_ptr`, `spends_ptr` must have `len` `f64`s; `out_ptr` 6 `f64`s.
#[no_mangle]
pub unsafe extern "C" fn wasm_compute_vendor_summary(
    otifs_ptr: *const f64,
    delays_ptr: *const f64,
    spends_ptr: *const f64,
    len: usize,
    out_ptr: *mut f64,
) -> u32 {
    if out_ptr.is_null() {
        return 0;
    }
    let summary = if otifs_ptr.is_null() || delays_ptr.is_null() || spends_ptr.is_null() || len == 0
    {
        siparis_domain::vendor_kpi::compute_vendor_portfolio_summary(&[], &[], &[])
    } else {
        siparis_domain::vendor_kpi::compute_vendor_portfolio_summary(
            slice::from_raw_parts(otifs_ptr, len),
            slice::from_raw_parts(delays_ptr, len),
            slice::from_raw_parts(spends_ptr, len),
        )
    };
    let out = slice::from_raw_parts_mut(out_ptr, 6);
    out[0] = summary.total_count as f64;
    out[1] = summary.avg_otif as f64;
    out[2] = summary.avg_delay as f64;
    out[3] = summary.total_spend;
    out[4] = summary.dependency_ratio as f64;
    out[5] = summary.low_perf_count as f64;
    1
}

/// # Safety
/// `qtys_ptr`/`fallbacks_ptr` have `item_count` `f64`s; `matrix_ptr` has `supplier_count * item_count` `f64`s.
#[no_mangle]
pub unsafe extern "C" fn wasm_select_best_single_supplier(
    qtys_ptr: *const f64,
    fallbacks_ptr: *const f64,
    matrix_ptr: *const f64,
    item_count: usize,
    supplier_count: usize,
) -> i32 {
    if qtys_ptr.is_null()
        || fallbacks_ptr.is_null()
        || matrix_ptr.is_null()
        || item_count == 0
        || supplier_count == 0
    {
        return -1;
    }
    match siparis_domain::purchasing::select_best_single_supplier(
        slice::from_raw_parts(qtys_ptr, item_count),
        slice::from_raw_parts(fallbacks_ptr, item_count),
        slice::from_raw_parts(matrix_ptr, supplier_count * item_count),
        supplier_count,
    ) {
        Some((idx, _)) => idx as i32,
        None => -1,
    }
}
