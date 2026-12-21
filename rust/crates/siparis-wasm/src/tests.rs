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

#[test]
fn ffi_aisrp_vision_and_gtin_kernels() {
    let mut rgba = vec![0u8; 4 * 4 * 4];
    for y in 0..4 {
        for x in 0..4 {
            let v = if (x + y) % 2 == 0 { 240u8 } else { 20u8 };
            let p = (y * 4 + x) * 4;
            rgba[p] = v;
            rgba[p + 1] = v;
            rgba[p + 2] = v;
            rgba[p + 3] = 255;
        }
    }
    let mut out = [0.0f64; 4];
    let ok = unsafe { wasm_analyze_image_quality(rgba.as_ptr(), 4, 4, out.as_mut_ptr()) };
    assert_eq!(ok, 1);
    assert!(out[0] > 0.0 && out[2] > 50.0);
    let otsu = unsafe { wasm_compute_otsu_threshold(rgba.as_ptr(), 16) };
    assert!((20..=240).contains(&otsu));
    let enhanced = unsafe { wasm_enhance_rgba_frame(rgba.as_mut_ptr(), 4, 4, 0) };
    assert_eq!(enhanced, 1);

    let valid_ean = b"8690000000012";
    let bad_ean = b"8690000000019";
    assert_eq!(
        unsafe { wasm_validate_gtin_checksum(valid_ean.as_ptr(), valid_ean.len()) },
        1
    );
    assert_eq!(
        unsafe { wasm_validate_gtin_checksum(bad_ean.as_ptr(), bad_ean.len()) },
        0
    );
}

#[test]
fn ffi_aisrp_match_and_core_kernels() {
    let raw = "Etiket: PP010101010000 Combo Cadillac";
    let sku_len = unsafe { wasm_aisrp_extract_sku(raw.as_ptr(), raw.len()) };
    let sku =
        unsafe { std::str::from_utf8(slice::from_raw_parts(wasm_result_ptr(), sku_len)).unwrap() };
    assert_eq!(sku, "PP010101010000");

    let q = "KISA BEYAZ YAY";
    let p = "KISA BEYAZ YAY";
    assert_eq!(
        unsafe { wasm_aisrp_score_name(q.as_ptr(), q.len(), p.as_ptr(), p.len()) },
        10_000
    );
    let q_conflict = "VIDA M8 20MM";
    let p_conflict = "VIDA M10 20MM";
    assert_eq!(
        unsafe {
            wasm_aisrp_score_name(
                q_conflict.as_ptr(),
                q_conflict.len(),
                p_conflict.as_ptr(),
                p_conflict.len(),
            )
        },
        0
    );

    let qr = "https://id.gs1.org/01/08690000000012/10/LOT42";
    let qr_len = unsafe { wasm_aisrp_classify_qr_json(qr.as_ptr(), qr.len()) };
    let qr_json =
        unsafe { std::str::from_utf8(slice::from_raw_parts(wasm_result_ptr(), qr_len)).unwrap() };
    assert!(qr_json.contains("LOT42"));

    let lbl = "SKU: PP002540\nLOT: B2026\nSELULOZIK TINER 50MM";
    let lbl_len = unsafe { wasm_aisrp_analyze_label_json(lbl.as_ptr(), lbl.len()) };
    let lbl_json =
        unsafe { std::str::from_utf8(slice::from_raw_parts(wasm_result_ptr(), lbl_len)).unwrap() };
    assert!(lbl_json.contains("PP002540") && lbl_json.contains("B2026"));
}
