//! CSV delimiter detection, quoted field counting, international address & shipment status classification.

use crate::search::fold_turkish;

pub const SHIPMENT_OPEN: u32 = 0;
pub const SHIPMENT_PREPARING: u32 = 1;
pub const SHIPMENT_DISPATCHED: u32 = 2;
pub const SHIPMENT_DELIVERED: u32 = 3;

const INTERNATIONAL_KEYWORDS: &[&str] = &[
    "yurtdisi",
    "export",
    "gumruk",
    "almanya",
    "germany",
    "deutschland",
    "usa",
    "america",
    "ingiltere",
    "england",
    "uk",
    "fransa",
    "france",
    "italya",
    "italy",
    "ispanya",
    "spain",
    "hollanda",
    "netherlands",
    "belcika",
    "belgium",
    "isvec",
    "sweden",
    "norvec",
    "norway",
    "rusya",
    "russia",
    "azerbaycan",
    "azerbaijan",
    "irak",
    "iraq",
    "dubai",
    "uae",
    "suudi",
    "saudi",
    "katar",
    "qatar",
    "kuveyt",
    "kuwait",
];

pub fn detect_csv_delimiter(sample: &[u8]) -> u8 {
    let mut semi = 0usize;
    let mut comma = 0usize;
    let mut tab = 0usize;
    let mut in_quotes = false;

    for &b in sample {
        match b {
            b'"' => in_quotes = !in_quotes,
            b';' if !in_quotes => semi += 1,
            b',' if !in_quotes => comma += 1,
            b'\t' if !in_quotes => tab += 1,
            _ => {}
        }
    }

    if semi >= comma && semi >= tab && semi > 0 {
        b';'
    } else if tab >= comma && tab > 0 {
        b'\t'
    } else if comma > 0 {
        b','
    } else {
        b';'
    }
}

pub fn count_csv_fields(line: &[u8], delimiter: u8) -> usize {
    if line.is_empty() {
        return 0;
    }
    let mut count = 1usize;
    let mut in_quotes = false;
    for &b in line {
        if b == b'"' {
            in_quotes = !in_quotes;
        } else if b == delimiter && !in_quotes {
            count += 1;
        }
    }
    count
}

pub fn is_international_address(address: &str) -> bool {
    let folded = fold_turkish(address);
    if folded.is_empty() {
        return false;
    }
    INTERNATIONAL_KEYWORDS.iter().any(|kw| folded.contains(kw))
}

pub fn classify_shipment_delivery_status(raw: &str) -> u32 {
    let folded = fold_turkish(raw);
    if folded.contains("haz") {
        SHIPMENT_PREPARING
    } else if folded.contains("sevk") || folded.contains("yolda") {
        SHIPMENT_DISPATCHED
    } else if folded.contains("teslim") || folded.contains("bitti") || folded.contains("tamam") {
        SHIPMENT_DELIVERED
    } else {
        SHIPMENT_OPEN
    }
}
