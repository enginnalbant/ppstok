//! Rust/WASM AISRP matching, Aurolis SKU grammar extraction, Turkish name scoring,
//! barcode/GS1 validation, QR classification, and label parsing C-ABI entry points.

use crate::ffi_text::{read_utf8, store_result};
use std::collections::HashSet;

fn fold_turkish_upper(input: &str) -> String {
    input
        .chars()
        .map(|c| match c {
            'Ç' | 'ç' => 'C',
            'Ğ' | 'ğ' => 'G',
            'İ' | 'I' | 'ı' | 'i' => 'I',
            'Ö' | 'ö' => 'O',
            'Ş' | 'ş' => 'S',
            'Ü' | 'ü' => 'U',
            _ => c.to_ascii_uppercase(),
        })
        .collect()
}

fn is_aurolis_sku_token(tok: &str) -> bool {
    let b = tok.as_bytes();
    if b.len() < 4 || b.len() > 20 {
        return false;
    }
    let starts_pp = b.starts_with(b"PP") && b.len() >= 5;
    let starts_ris = b.starts_with(b"RIS.") && b.len() >= 8;
    if !starts_pp && !starts_ris {
        return false;
    }
    let digits = b.iter().filter(|c| c.is_ascii_digit()).count();
    digits >= 2
        && b.iter()
            .all(|c| c.is_ascii_alphanumeric() || *c == b'-' || *c == b'.')
}

/// Extracts the first valid Aurolis stock code (`PP...`, `PPOFS...`, `PPA...`, `PPM...`, `RIS...`).
///
/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_aisrp_extract_sku(ptr: *const u8, len: usize) -> usize {
    let folded = fold_turkish_upper(read_utf8(ptr, len));
    for raw_tok in folded.split(|c: char| !(c.is_ascii_alphanumeric() || c == '-' || c == '.')) {
        let tok = raw_tok.trim_matches(|c| c == '-' || c == '.');
        if is_aurolis_sku_token(tok) {
            return store_result(tok.to_string());
        }
    }
    store_result(String::new())
}

/// Scores Turkish-folded product name similarity in basis points `[0..=10000]` with technical attribute conflict rejection.
///
/// # Safety
/// `q_ptr` (`q_len`) and `p_ptr` (`p_len`) must point to readable UTF-8 slices.
#[no_mangle]
pub unsafe extern "C" fn wasm_aisrp_score_name(
    q_ptr: *const u8,
    q_len: usize,
    p_ptr: *const u8,
    p_len: usize,
) -> u32 {
    let q_raw = read_utf8(q_ptr, q_len);
    let p_raw = read_utf8(p_ptr, p_len);
    let q_fold = aisrp_core::normalize_text(q_raw);
    let p_fold = aisrp_core::normalize_text(p_raw);
    if q_fold.len() < 3 || p_fold.is_empty() {
        return 0;
    }
    if q_fold == p_fold {
        return 10_000;
    }
    let q_toks: Vec<&str> = q_fold.split_whitespace().filter(|t| t.len() >= 2).collect();
    let p_toks: HashSet<&str> = p_fold.split_whitespace().filter(|t| t.len() >= 2).collect();
    if q_toks.is_empty() || p_toks.is_empty() {
        return 0;
    }
    let mut hits = 0usize;
    for &t in &q_toks {
        if p_toks.contains(t)
            || (t.len() >= 4
                && p_toks
                    .iter()
                    .any(|&pt| pt.len() >= 4 && (pt.contains(t) || t.contains(pt))))
        {
            hits += 1;
        }
    }
    let recall = hits as f64 / q_toks.len() as f64;
    if recall < 0.6 {
        return 0;
    }
    let q_attrs = aisrp_core::extract_technical_attributes(q_raw);
    let p_attrs = aisrp_core::extract_technical_attributes(p_raw);
    for (k, qv) in &q_attrs {
        if let Some(pv) = p_attrs.get(k) {
            if pv != qv {
                return 0;
            }
        }
    }
    let precision = hits as f64 / p_toks.len() as f64;
    ((recall * 0.65 + precision * 0.35) * 10_000.0)
        .round()
        .clamp(0.0, 10_000.0) as u32
}

/// Validates barcode & GS1-128/DataMatrix via `aisrp-core`, writing JSON into the shared result buffer.
///
/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_aisrp_validate_barcode_json(ptr: *const u8, len: usize) -> usize {
    let val = aisrp_core::validate_barcode(read_utf8(ptr, len), None);
    store_result(serde_json::to_string(&val).unwrap_or_default())
}

/// Classifies QR payload (GS1 Digital Link, Aurolis QR, JSON, URL safety) via `aisrp-core`.
///
/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_aisrp_classify_qr_json(ptr: *const u8, len: usize) -> usize {
    let qr = aisrp_core::classify_qr(read_utf8(ptr, len));
    store_result(serde_json::to_string(&qr).unwrap_or_default())
}

/// Extracts structured label fields & technical attributes via `aisrp-core`.
///
/// # Safety
/// `ptr` must point to `len` readable UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_aisrp_analyze_label_json(ptr: *const u8, len: usize) -> usize {
    let analysis = aisrp_core::analyze_label(read_utf8(ptr, len));
    store_result(serde_json::to_string(&analysis).unwrap_or_default())
}
