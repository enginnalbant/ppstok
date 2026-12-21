//! WebAssembly JSON C-ABI entry points for Product Intelligence Engine.

use product_intelligence_core::{
    analyze_product, classify_product, default_taxonomy, run_evaluation_benchmark, PolicyConfig,
    ProductInput,
};
use std::cell::RefCell;
use std::slice;

thread_local! {
    static PI_RESULT_BUF: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

fn store_pi_json(json: String) -> usize {
    let bytes = json.into_bytes();
    let len = bytes.len();
    PI_RESULT_BUF.with(|buf| {
        let mut guard = buf.borrow_mut();
        guard.clear();
        guard.extend_from_slice(&bytes);
    });
    len
}

#[no_mangle]
pub extern "C" fn wasm_pi_result_ptr() -> *const u8 {
    PI_RESULT_BUF.with(|buf| buf.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn wasm_pi_result_len() -> usize {
    PI_RESULT_BUF.with(|buf| buf.borrow().len())
}

unsafe fn read_json_str<'a>(ptr: *const u8, len: usize) -> &'a str {
    if ptr.is_null() || len == 0 {
        return "";
    }
    std::str::from_utf8(slice::from_raw_parts(ptr, len)).unwrap_or("")
}

/// # Safety
/// `ptr` must point to `len` readable UTF-8 JSON bytes representing `ProductInput`.
#[no_mangle]
pub unsafe extern "C" fn wasm_pi_analyze_product(ptr: *const u8, len: usize) -> usize {
    let raw = read_json_str(ptr, len);
    match serde_json::from_str::<ProductInput>(raw) {
        Ok(input) => {
            store_pi_json(serde_json::to_string(&analyze_product(&input)).unwrap_or_default())
        }
        Err(_) => store_pi_json("{\"error\":\"invalid_product_input\"}".to_string()),
    }
}

/// # Safety
/// `ptr` must point to `len` readable UTF-8 JSON bytes representing `ProductInput`.
#[no_mangle]
pub unsafe extern "C" fn wasm_pi_classify_product(ptr: *const u8, len: usize) -> usize {
    let raw = read_json_str(ptr, len);
    match serde_json::from_str::<ProductInput>(raw) {
        Ok(input) => {
            let taxonomy = default_taxonomy();
            let res = classify_product(&input, &taxonomy, &PolicyConfig::default());
            store_pi_json(serde_json::to_string(&res).unwrap_or_default())
        }
        Err(_) => store_pi_json("{\"error\":\"invalid_product_input\"}".to_string()),
    }
}

#[no_mangle]
pub extern "C" fn wasm_pi_run_evaluation() -> usize {
    let report = run_evaluation_benchmark(&PolicyConfig::default());
    store_pi_json(serde_json::to_string(&report).unwrap_or_default())
}
