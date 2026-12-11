use crate::*;
use std::slice;

#[test]
fn ffi_alloc_dealloc_and_batch_financials_work() {
    let ptr = wasm_alloc(32);
    assert!(!ptr.is_null());
    unsafe { wasm_dealloc(ptr, 32) };

    let packed = [10.0, 100.0, 10.0, 20.0, 0.0, 5.0, 10.0];
    let mut out = [0.0; 5];
    let ok = unsafe { wasm_compute_batch_financials(packed.as_ptr(), 1, out.as_mut_ptr()) };
    assert_eq!(ok, 1);
    assert!((out[0] - 900.0).abs() < 1e-6);
    assert!((out[4] - 990.0).abs() < 1e-6);
}

#[test]
fn ffi_cari_vendor_and_supplier_selection() {
    let debits = [100.0, 50.0];
    let credits = [400.0, 0.0];
    let flags = [1u8, 2u8];
    let mut out = [0.0; 7];
    let ok = unsafe {
        wasm_compute_cari_reporting_summary(
            debits.as_ptr(),
            credits.as_ptr(),
            flags.as_ptr(),
            2,
            out.as_mut_ptr(),
        )
    };
    assert_eq!(ok, 1);
    assert!((out[2] - 250.0).abs() < 1e-9);

    let qtys = [10.0, 5.0];
    let fb = [100.0, 100.0];
    let mat = [50.0, 50.0, 40.0, 40.0];
    let best =
        unsafe { wasm_select_best_single_supplier(qtys.as_ptr(), fb.as_ptr(), mat.as_ptr(), 2, 2) };
    assert_eq!(best, 1);
}

#[test]
fn ffi_text_buffer_and_stats_roundtrip() {
    let input = "istanbul çelik";
    let len = unsafe { wasm_turkish_text_transform(input.as_ptr(), input.len(), 0) };
    let out_ptr = wasm_result_ptr();
    assert_eq!(wasm_result_len(), len);
    let out_str = unsafe { std::str::from_utf8(slice::from_raw_parts(out_ptr, len)).unwrap() };
    assert_eq!(out_str, "İSTANBUL ÇELİK");

    let mut stats = [0u32; 3];
    unsafe { wasm_compute_text_stats(input.as_ptr(), input.len(), stats.as_mut_ptr()) };
    assert_eq!(stats, [14, 2, 1]);
}
