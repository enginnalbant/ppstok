//! UTF-8 Turkish text, mojibake repair, CSV, shipment status, and Cari abbreviation WASM FFI exports.

use std::cell::RefCell;
use std::slice;

thread_local! {
    static RESULT_BUF: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

pub(crate) fn store_result(text: String) -> usize {
    let bytes = text.into_bytes();
    let len = bytes.len();
    RESULT_BUF.with(|buf| {
        let mut guard = buf.borrow_mut();
        guard.clear();
        guard.extend_from_slice(&bytes);
    });
    len
}

#[no_mangle]
pub extern "C" fn wasm_result_ptr() -> *const u8 {
    RESULT_BUF.with(|buf| buf.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn wasm_result_len() -> usize {
    RESULT_BUF.with(|buf| buf.borrow().len())
}

pub(crate) unsafe fn read_utf8<'a>(ptr: *const u8, len: usize) -> &'a str {
    if ptr.is_null() || len == 0 {
        return "";
    }
    std::str::from_utf8(slice::from_raw_parts(ptr, len)).unwrap_or("")
}

/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_clean_turkish_mojibake(ptr: *const u8, len: usize) -> usize {
    store_result(siparis_domain::search::clean_turkish_mojibake(read_utf8(
        ptr, len,
    )))
}

/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_normalize_turkish(ptr: *const u8, len: usize) -> usize {
    store_result(siparis_domain::search::normalize_turkish_string(read_utf8(
        ptr, len,
    )))
}

/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_turkish_text_transform(
    ptr: *const u8,
    len: usize,
    mode: u32,
) -> usize {
    store_result(siparis_domain::text_tools::transform_turkish_text(
        read_utf8(ptr, len),
        mode,
    ))
}

/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes; `out_ptr` to 3 writable `u32`s.
#[no_mangle]
pub unsafe extern "C" fn wasm_compute_text_stats(ptr: *const u8, len: usize, out_ptr: *mut u32) {
    if out_ptr.is_null() {
        return;
    }
    let stats = siparis_domain::text_tools::compute_text_stats(read_utf8(ptr, len));
    let out = slice::from_raw_parts_mut(out_ptr, 3);
    out[0] = stats.char_count;
    out[1] = stats.word_count;
    out[2] = stats.line_count;
}

/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_cari_abbreviation(ptr: *const u8, len: usize) -> usize {
    store_result(siparis_domain::text_tools::cari_abbreviation(read_utf8(
        ptr, len,
    )))
}

/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_classify_shipment_status(ptr: *const u8, len: usize) -> u32 {
    siparis_domain::csv_fields::classify_shipment_delivery_status(read_utf8(ptr, len))
}

/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_is_international_address(ptr: *const u8, len: usize) -> u32 {
    u32::from(siparis_domain::csv_fields::is_international_address(
        read_utf8(ptr, len),
    ))
}

/// # Safety
/// `ptr` must point to `len` readable bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_detect_csv_delimiter(ptr: *const u8, len: usize) -> u32 {
    if ptr.is_null() || len == 0 {
        return b';' as u32;
    }
    siparis_domain::csv_fields::detect_csv_delimiter(slice::from_raw_parts(ptr, len)) as u32
}

/// # Safety
/// `ptr` must point to `len` readable bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_count_csv_fields(ptr: *const u8, len: usize, delimiter: u32) -> u32 {
    if ptr.is_null() || len == 0 {
        return 0;
    }
    siparis_domain::csv_fields::count_csv_fields(
        slice::from_raw_parts(ptr, len),
        (delimiter & 0xFF) as u8,
    ) as u32
}
