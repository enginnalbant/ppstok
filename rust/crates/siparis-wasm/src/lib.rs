//! WebAssembly C-ABI entry points delegating to `siparis-domain`.
//! All `unsafe` blocks are strictly confined to documented pointer/length FFI boundaries.

mod ffi_aisrp;
mod ffi_aisrp_match;
mod ffi_analytics;
mod ffi_intelligence;
mod ffi_text;
#[cfg(test)]
mod tests;

pub use ffi_aisrp::*;
pub use ffi_aisrp_match::*;
pub use ffi_analytics::*;
pub use ffi_intelligence::*;
pub use ffi_text::*;

use std::alloc::{alloc, dealloc, Layout};
use std::slice;

/// Allocates `len` bytes in WASM linear memory aligned to 8 bytes.
#[no_mangle]
pub extern "C" fn wasm_alloc(len: usize) -> *mut u8 {
    let safe_len = len.max(1);
    let Ok(layout) = Layout::from_size_align(safe_len, 8) else {
        return std::ptr::null_mut();
    };
    // SAFETY: `safe_len >= 1` and alignment is a valid power of two.
    unsafe { alloc(layout) }
}

/// Frees a buffer previously allocated by `wasm_alloc`.
///
/// # Safety
/// `ptr` must have been returned by `wasm_alloc(len)` and not yet freed.
#[no_mangle]
pub unsafe extern "C" fn wasm_dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() {
        return;
    }
    let safe_len = len.max(1);
    if let Ok(layout) = Layout::from_size_align(safe_len, 8) {
        dealloc(ptr, layout);
    }
}

#[no_mangle]
pub extern "C" fn wasm_convert_to_try(amount: f64, currency_code: u32) -> f64 {
    siparis_domain::currency::convert_to_try(amount, currency_code)
}

/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_parse_safe_number(ptr: *const u8, len: usize, fallback: f64) -> f64 {
    if ptr.is_null() || len == 0 {
        return fallback;
    }
    let bytes = slice::from_raw_parts(ptr, len);
    match std::str::from_utf8(bytes) {
        Ok(s) => siparis_domain::currency::parse_safe_number(s, fallback),
        Err(_) => fallback,
    }
}

#[no_mangle]
pub extern "C" fn wasm_compute_item_net_payable(
    quantity: f64,
    unit_price: f64,
    discount_rate: f64,
    vat_rate: f64,
    vat_including: u32,
    tevkifat_num: f64,
    tevkifat_den: f64,
) -> f64 {
    siparis_domain::financial::compute_item_financials(
        quantity,
        unit_price,
        discount_rate,
        vat_rate,
        vat_including != 0,
        tevkifat_num,
        tevkifat_den,
    )
    .net_payable
}

#[no_mangle]
pub extern "C" fn wasm_compute_item_total_with_vat(
    quantity: f64,
    unit_price: f64,
    discount_rate: f64,
    vat_rate: f64,
    vat_including: u32,
) -> f64 {
    siparis_domain::financial::compute_item_financials(
        quantity,
        unit_price,
        discount_rate,
        vat_rate,
        vat_including != 0,
        0.0,
        0.0,
    )
    .with_vat
}

/// # Safety
/// `qty_ptr` and `price_ptr` must each point to `len` readable `f64` elements.
#[no_mangle]
pub unsafe extern "C" fn wasm_inventory_valuation(
    qty_ptr: *const f64,
    price_ptr: *const f64,
    len: usize,
) -> f64 {
    if qty_ptr.is_null() || price_ptr.is_null() || len == 0 {
        return 0.0;
    }
    let qtys = slice::from_raw_parts(qty_ptr, len);
    let prices = slice::from_raw_parts(price_ptr, len);
    siparis_domain::inventory::compute_inventory_valuation(qtys, prices)
}

#[no_mangle]
pub extern "C" fn wasm_forecast_month(m0: f64, m1: f64, m2: f64, step: u32) -> f64 {
    let forecast = siparis_domain::inventory::compute_consumption_forecast(m0, m1, m2);
    match step {
        1 => forecast[0],
        2 => forecast[1],
        3 => forecast[2],
        _ => {
            let avg = (m0 + m1 + m2) / 3.0;
            let slope = (m2 - m0) / 2.0;
            (avg + slope * (step as f64) * 0.5).round().max(0.0)
        }
    }
}

#[no_mangle]
pub extern "C" fn wasm_compute_otif_score(
    on_time: u32,
    in_full: u32,
    total_deliveries: u32,
    total_items: u32,
) -> u32 {
    siparis_domain::vendor_kpi::compute_otif_score(on_time, in_full, total_deliveries, total_items)
}

#[no_mangle]
pub extern "C" fn wasm_compute_avg_delay(
    delayed_days_sum: i32,
    total_deliveries: u32,
    on_time_deliveries: u32,
) -> i32 {
    siparis_domain::vendor_kpi::compute_avg_delay(
        delayed_days_sum,
        total_deliveries,
        on_time_deliveries,
    )
}

#[no_mangle]
pub extern "C" fn wasm_compute_vendor_grade(otif_score: u32) -> u32 {
    siparis_domain::vendor_kpi::classify_vendor_grade(otif_score)
}

/// # Safety
/// `haystack_ptr` (`haystack_len`) and `query_ptr` (`query_len`) must be readable UTF-8 slices.
#[no_mangle]
pub unsafe extern "C" fn wasm_score_turkish_match(
    haystack_ptr: *const u8,
    haystack_len: usize,
    query_ptr: *const u8,
    query_len: usize,
) -> u32 {
    if query_ptr.is_null() || query_len == 0 {
        return 100;
    }
    if haystack_ptr.is_null() || haystack_len == 0 {
        return 0;
    }
    let h = std::str::from_utf8(slice::from_raw_parts(haystack_ptr, haystack_len)).unwrap_or("");
    let q = std::str::from_utf8(slice::from_raw_parts(query_ptr, query_len)).unwrap_or("");
    siparis_domain::search::score_match(h, q)
}

/// # Safety
/// `amounts_ptr`, `dirs_ptr`, `out_balances_ptr` must have `len` elements; `out_summary_ptr` 3 `f64`s.
#[no_mangle]
pub unsafe extern "C" fn wasm_compute_running_balances(
    amounts_ptr: *const f64,
    dirs_ptr: *const u8,
    out_balances_ptr: *mut f64,
    out_summary_ptr: *mut f64,
    len: usize,
) -> u32 {
    if amounts_ptr.is_null()
        || dirs_ptr.is_null()
        || out_balances_ptr.is_null()
        || out_summary_ptr.is_null()
    {
        return 0;
    }
    let amounts = slice::from_raw_parts(amounts_ptr, len);
    let dirs = slice::from_raw_parts(dirs_ptr, len);
    let out_bal = slice::from_raw_parts_mut(out_balances_ptr, len);
    let summary = siparis_domain::reconciliation::compute_running_balances(amounts, dirs, out_bal);
    let out_sum = slice::from_raw_parts_mut(out_summary_ptr, 3);
    out_sum[0] = summary.total_balance;
    out_sum[1] = summary.total_credit;
    out_sum[2] = summary.total_debit;
    len as u32
}

#[no_mangle]
pub extern "C" fn wasm_mutabakat_diff(our_balance: f64, supplier_balance: f64) -> f64 {
    siparis_domain::reconciliation::compute_mutabakat(our_balance, supplier_balance).diff
}

#[no_mangle]
pub extern "C" fn wasm_is_mutabakat_matched(our_balance: f64, supplier_balance: f64) -> u32 {
    u32::from(
        siparis_domain::reconciliation::compute_mutabakat(our_balance, supplier_balance)
            .is_reconciled,
    )
}
