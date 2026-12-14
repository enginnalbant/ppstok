//! Mod-10 GTIN/EAN/UPC validation, GS1-128 & GS1 Digital Link parsing, and safe QR classification.

use crate::{BarcodeValidation, Gs1ParsedData};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

const AIS: [&str; 4] = ["01", "10", "17", "21"];
const BAD_URI: [&str; 3] = ["javascript:", "data:", "vbscript:"];
const GTIN_SYMS: [(usize, &str); 4] = [(8, "EAN_8"), (12, "UPC_A"), (13, "EAN_13"), (14, "ITF_14")];

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum QrPayloadKind {
    PlainText,
    StockCode,
    ProductUrl,
    Gs1DigitalLink,
    StructuredJson,
    AurolisInternal,
    #[default]
    Unknown,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct QrClassification {
    pub kind: QrPayloadKind,
    pub raw_value: String,
    pub valid: bool,
    pub allow_auto_navigate: bool,
    pub safe_summary: String,
    pub stock_code: Option<String>,
    pub domain_host: Option<String>,
    pub gs1: Option<Gs1ParsedData>,
    pub reason: Option<String>,
}

pub fn verify_mod10_gtin(code: &str) -> bool {
    let (b, n) = (code.as_bytes(), code.len());
    if !matches!(n, 8 | 12 | 13 | 14) || !b.iter().all(u8::is_ascii_digit) {
        return false;
    }
    let mut sum = 0u32;
    for (i, &c) in b[..n - 1].iter().rev().enumerate() {
        sum += ((c - b'0') as u32) * if i % 2 == 0 { 3 } else { 1 };
    }
    ((10 - (sum % 10)) % 10) == (b[n - 1] - b'0') as u32
}

fn build_gs1(ais: BTreeMap<String, String>) -> Option<Gs1ParsedData> {
    let exp = ais.get("17").and_then(|v| {
        let mm: u32 = v.get(2..4)?.parse().ok()?;
        let dd: u32 = v.get(4..6)?.parse().ok()?;
        let d = if dd == 0 { "01" } else { &v[4..6] };
        let ok = v.len() == 6 && (1..=12).contains(&mm) && dd <= 31;
        ok.then(|| format!("20{}-{}-{}", &v[0..2], &v[2..4], d))
    });
    (!ais.is_empty()).then(|| Gs1ParsedData {
        gtin: ais.get("01").cloned(),
        batch_lot: ais.get("10").cloned(),
        expiration_date: exp,
        serial_number: ais.get("21").cloned(),
        raw_ais: ais,
    })
}

pub fn parse_gs1_128(raw: &str) -> Option<Gs1ParsedData> {
    let s = raw.trim().trim_start_matches("]C1");
    let s = s.trim_start_matches("]d2");
    let mut ais = BTreeMap::new();
    if s.starts_with('(') {
        for part in s.split('(').skip(1) {
            let (ai, val) = part.split_once(')')?;
            let v = val.trim_end_matches('\u{001d}');
            if AIS.contains(&ai) && !v.is_empty() {
                ais.insert(ai.into(), v.into());
            }
        }
        return build_gs1(ais);
    }
    let (b, mut i) = (s.as_bytes(), 0);
    while i + 2 <= b.len() {
        if b[i] == 0x1d {
            i += 1;
            continue;
        }
        let ai = &s[i..i + 2];
        i += 2;
        let end = match ai {
            "01" if i + 14 <= b.len() => i + 14,
            "17" if i + 6 <= b.len() => i + 6,
            "10" | "21" => s[i..].find('\u{001d}').map_or(b.len(), |p| i + p),
            _ => return None,
        };
        if end > i {
            ais.insert(ai.into(), s[i..end].into());
        }
        i = end;
    }
    build_gs1(ais)
}

pub fn parse_gs1_digital_link(url: &str) -> Option<Gs1ParsedData> {
    let (sch, after) = url.trim().split_once("://")?;
    let (_, pq) = (sch == "http" || sch == "https").then(|| after.split_once('/'))??;
    let (path, q) = pq.split_once('?').unwrap_or((pq, ""));
    let mut ais = BTreeMap::new();
    let mut it = path.split('/').filter(|x| !x.is_empty());
    while let Some(k) = it.next() {
        if let Some(v) = AIS.contains(&k).then(|| it.next()).flatten() {
            ais.insert(k.into(), v.into());
        }
    }
    for (k, v) in q.split('&').filter_map(|p| p.split_once('=')) {
        if AIS.contains(&k) && !v.is_empty() {
            ais.insert(k.into(), v.into());
        }
    }
    ais.contains_key("01").then(|| build_gs1(ais)).flatten()
}

pub fn validate_barcode(raw: &str, hint: Option<&str>) -> BarcodeValidation {
    let c = raw.trim();
    let mut o = BarcodeValidation {
        raw_value: raw.into(),
        symbology: "UNKNOWN".into(),
        ..Default::default()
    };
    let dig = c.bytes().all(|b| b.is_ascii_digit());
    let gsym = GTIN_SYMS.iter().find(|x| dig && x.0 == c.len());
    if c.is_empty() {
        o.reason = Some("Empty barcode".into());
    } else if let Some(g) = parse_gs1_digital_link(c).or_else(|| parse_gs1_128(c)) {
        let ok = g.gtin.as_deref().is_none_or(verify_mod10_gtin);
        let sym = if c.starts_with('h') {
            "GS1_DIGITAL_LINK"
        } else {
            "GS1_128"
        };
        o.valid = ok;
        o.check_digit_valid = ok;
        o.symbology = sym.into();
        o.canonical_value = g.gtin.clone().unwrap_or_else(|| c.into());
        o.gs1 = Some(g);
        o.reason = (!ok).then(|| "Invalid GS1 GTIN".into());
    } else if let Some(&(_, sym)) = gsym {
        let ok = verify_mod10_gtin(c);
        o.valid = ok;
        o.check_digit_valid = ok;
        o.symbology = hint.unwrap_or(sym).to_uppercase();
        o.canonical_value = c.into();
        o.reason = (!ok).then(|| format!("Mod-10 failed for {sym}"));
    } else {
        o.valid = c.len() >= 2;
        o.check_digit_valid = true;
        o.symbology = hint.unwrap_or("CODE_128").to_uppercase();
        o.canonical_value = c.to_uppercase();
        o.reason = (!o.valid).then(|| "Barcode too short".into());
    }
    o
}

pub fn classify_qr(raw: &str) -> QrClassification {
    use QrPayloadKind::*;
    let (t, lo) = (raw.trim(), raw.trim().to_ascii_lowercase());
    let mut o = QrClassification {
        raw_value: raw.into(),
        safe_summary: "QR payload".into(),
        ..Default::default()
    };
    if t.is_empty() || BAD_URI.iter().any(|p| lo.starts_with(p)) {
        o.safe_summary = "Blocked unsafe QR".into();
        o.reason = Some("Unsafe URI".into());
        return o;
    }
    let after = t.split_once("://").map(|x| x.1);
    let host: Option<String> = after.map(|r| r.split('/').next().unwrap_or("").into());
    if let Some(g) = parse_gs1_digital_link(t) {
        o.kind = Gs1DigitalLink;
        o.valid = g.gtin.as_deref().is_some_and(verify_mod10_gtin);
        o.safe_summary = "GS1 Digital Link".into();
        o.stock_code = g.gtin.clone();
        o.domain_host = host;
        o.gs1 = Some(g);
    } else if lo.starts_with("aurolis:") {
        let tail = t.rsplit(':').next().unwrap_or("");
        let c = tail.trim_start_matches('/').to_string();
        o.kind = AurolisInternal;
        o.valid = !c.is_empty();
        o.stock_code = o.valid.then_some(c);
    } else if lo.starts_with("http://") || lo.starts_with("https://") {
        o.kind = ProductUrl;
        o.valid = host.as_deref().is_some_and(|h| !h.is_empty());
        o.safe_summary = "External URL".into();
        o.domain_host = host;
    } else if let Ok(serde_json::Value::Object(map)) = serde_json::from_str(t) {
        let keys = ["stockCode", "sku", "code"];
        let sc = keys.iter().find_map(|k| map.get(*k)?.as_str());
        o.kind = StructuredJson;
        o.valid = true;
        o.stock_code = sc.map(str::to_string);
    } else {
        let ch = |b: u8| b.is_ascii_alphanumeric() || b"-_.".contains(&b);
        let ok = !t.contains(' ') && t.len() <= 32 && t.bytes().all(ch);
        o.kind = if ok { StockCode } else { PlainText };
        o.valid = true;
        o.stock_code = ok.then(|| t.to_uppercase());
    }
    o
}
