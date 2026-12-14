//! AISRP Core Engine — Pure Rust domain logic for barcode/GS1/QR parsing,
//! multi-stage tenant-isolated product resolution, knowledge graph traversal,
//! scan session state machine, text/attribute extraction, and continuous learning.

pub mod barcode_gs1;
pub mod graph;
pub mod learning;
pub mod models;
pub mod resolver;
pub mod session;

#[cfg(test)]
mod tests;

pub use barcode_gs1::{
    classify_qr, parse_gs1_128, parse_gs1_digital_link, validate_barcode, verify_mod10_gtin,
    QrClassification, QrPayloadKind,
};
pub use graph::{GraphTraversalHit, KnowledgeGraphStore};
pub use learning::{FeedbackIngestResult, LearningEngine, OutboxBatchSummary, SyncOutboxWorker};
pub use models::*;
pub use resolver::ResolverIndex;
pub use session::{EventOutcome, ScanSessionEngine, SessionProcessResult};

use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct Gs1ParsedData {
    pub gtin: Option<String>,
    pub batch_lot: Option<String>,
    pub expiration_date: Option<String>,
    pub serial_number: Option<String>,
    pub raw_ais: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct BarcodeValidation {
    pub valid: bool,
    pub symbology: String,
    pub raw_value: String,
    pub canonical_value: String,
    pub check_digit_valid: bool,
    pub gs1: Option<Gs1ParsedData>,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct CatalogProduct {
    pub tenant_id: String,
    pub product_id: String,
    pub product_code: String,
    pub product_name: String,
    pub sku: Option<String>,
    pub mpn: Option<String>,
    pub brand: Option<String>,
    pub unit: String,
    pub aliases: Vec<String>,
    pub attributes: BTreeMap<String, String>,
    pub embedding: Vec<f32>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct LabelAnalysis {
    pub raw_text: String,
    pub normalized_text: String,
    pub stock_code_candidate: Option<String>,
    pub batch_number: Option<String>,
    pub serial_number: Option<String>,
    pub expiration_date: Option<String>,
    pub barcode: Option<BarcodeValidation>,
    pub qr: Option<QrClassification>,
    pub attributes: BTreeMap<String, String>,
}

pub fn normalize_text(input: &str) -> String {
    let s: String = input
        .chars()
        .map(|c| match c {
            'Ç' | 'ç' => 'c',
            'Ğ' | 'ğ' => 'g',
            'İ' | 'I' | 'ı' => 'i',
            'Ö' | 'ö' => 'o',
            'Ş' | 'ş' => 's',
            'Ü' | 'ü' => 'u',
            _ if c.is_ascii_alphanumeric() => c.to_ascii_lowercase(),
            _ => ' ',
        })
        .collect();
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn extract_technical_attributes(text: &str) -> BTreeMap<String, String> {
    let mut attrs = BTreeMap::new();
    let num = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    for tok in normalize_text(text).split_whitespace() {
        let n = tok.len();
        if tok.starts_with('m') && num(&tok[1..]) {
            attrs.insert("thread".into(), tok.to_uppercase());
        } else if (tok.ends_with("mm") || tok.ends_with("cm")) && n > 2 && num(&tok[..n - 2]) {
            attrs.insert("dimension".into(), tok.into());
        } else if tok.contains('x') && tok.split('x').all(num) {
            attrs.insert("size".into(), tok.into());
        } else if matches!(
            tok,
            "celik" | "steel" | "paslanmaz" | "aluminyum" | "ahsap" | "plastik"
        ) {
            attrs.insert("material".into(), tok.into());
        } else if matches!(
            tok,
            "galvaniz" | "mat" | "parlak" | "eloksal" | "krom" | "siyah"
        ) {
            attrs.insert("surface".into(), tok.into());
        } else if (tok.ends_with('v') || tok.ends_with('w') || tok.ends_with('a'))
            && n > 1
            && num(&tok[..n - 1])
        {
            attrs.insert("rating".into(), tok.to_uppercase());
        }
    }
    attrs
}

pub fn trigram_similarity(a: &str, b: &str) -> f64 {
    let grams = |s: &str| -> HashSet<String> {
        let ch: Vec<char> = format!("  {}  ", normalize_text(s)).chars().collect();
        ch.windows(3).map(|w| w.iter().collect()).collect()
    };
    let (ga, gb) = (grams(a), grams(b));
    let u = ga.union(&gb).count() as f64;
    if u == 0.0 {
        0.0
    } else {
        ga.intersection(&gb).count() as f64 / u
    }
}

pub fn cosine_similarity(a: &[f32], b: &[f32]) -> f64 {
    if a.is_empty() || a.len() != b.len() {
        return 0.0;
    }
    let (mut dot, mut na, mut nb) = (0.0, 0.0, 0.0);
    for (&x, &y) in a.iter().zip(b) {
        let (xf, yf) = (x as f64, y as f64);
        dot += xf * yf;
        na += xf * xf;
        nb += yf * yf;
    }
    if na == 0.0 || nb == 0.0 {
        0.0
    } else {
        (dot / (na.sqrt() * nb.sqrt())).clamp(0.0, 1.0)
    }
}

pub fn analyze_label(raw_text: &str) -> LabelAnalysis {
    let mut out = LabelAnalysis {
        raw_text: raw_text.into(),
        normalized_text: normalize_text(raw_text),
        attributes: extract_technical_attributes(raw_text),
        ..Default::default()
    };
    for line in raw_text.lines().map(str::trim).filter(|l| !l.is_empty()) {
        if line.starts_with("http://")
            || line.starts_with("https://")
            || line.starts_with("aurolis://")
        {
            let q = classify_qr(line);
            apply_gs1_fields(&mut out, q.gs1.as_ref());
            if out.stock_code_candidate.is_none() {
                out.stock_code_candidate = q.stock_code.clone();
            }
            out.qr = Some(q);
        } else if line.starts_with("(01)")
            || (line.len() >= 8 && line.bytes().all(|b| b.is_ascii_digit()))
        {
            let b = validate_barcode(line, None);
            apply_gs1_fields(&mut out, b.gs1.as_ref());
            if b.valid && out.stock_code_candidate.is_none() {
                out.stock_code_candidate = Some(b.canonical_value.clone());
            }
            out.barcode = Some(b);
        } else if let Some(r) = line
            .strip_prefix("LOT:")
            .or_else(|| line.strip_prefix("BATCH:"))
        {
            out.batch_number = Some(r.trim().into());
        } else if let Some(r) = line
            .strip_prefix("SN:")
            .or_else(|| line.strip_prefix("SERIAL:"))
        {
            out.serial_number = Some(r.trim().into());
        } else if let Some(r) = line
            .strip_prefix("SKU:")
            .or_else(|| line.strip_prefix("CODE:"))
        {
            out.stock_code_candidate = Some(r.trim().to_uppercase());
        }
    }
    out
}

fn apply_gs1_fields(out: &mut LabelAnalysis, gs1: Option<&Gs1ParsedData>) {
    if let Some(g) = gs1 {
        if out.batch_number.is_none() {
            out.batch_number = g.batch_lot.clone();
        }
        if out.serial_number.is_none() {
            out.serial_number = g.serial_number.clone();
        }
        if out.expiration_date.is_none() {
            out.expiration_date = g.expiration_date.clone();
        }
    }
}
