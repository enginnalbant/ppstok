//! Stages 1-5: Normalization, compound expression extraction, attribute parsing & identity.

use crate::models::{ExtractedAttribute, ExtractedExpression, ProductAnalysis, ProductInput};
use crate::terminology::{normalize_text, COMPOUND_TERMS, IDENTITY_TERMS};
use crate::understanding_dims::extract_standards_and_dimensions;

pub fn detect_language(raw: &str) -> String {
    let lower = raw.to_lowercase();
    let has_tr = raw.chars().any(|c| "çğıöşüÇĞİÖŞÜ".contains(c))
        || [
            "vida", "somun", "pul", "basli", "celik", "ahsap", "yay", "seti",
        ]
        .iter()
        .any(|w| lower.contains(w));
    let has_en = [
        "screw",
        "nut",
        "washer",
        "stainless",
        "steel",
        "spring",
        "reformer",
        "pan head",
    ]
    .iter()
    .any(|w| lower.contains(w));
    match (has_tr, has_en) {
        (true, true) => "mixed-tr-en".into(),
        (true, false) => "tr".into(),
        (false, true) => "en".into(),
        _ => "unknown".into(),
    }
}

fn infer_identity_from_text(norm: &str) -> Option<(String, String)> {
    if norm.contains("yay seti")
        || norm.contains("spring set")
        || norm.contains("yay ")
        || norm.ends_with(" yay")
    {
        return Some(("Accessory Spring".into(), "Pilates Equipment".into()));
    }
    if norm.contains("cadillac") {
        return Some(("Cadillac Reformer".into(), "Pilates Equipment".into()));
    }
    IDENTITY_TERMS
        .iter()
        .find(|entry| norm.split_whitespace().any(|tok| tok == entry.alias))
        .map(|entry| (entry.canonical.into(), entry.family.into()))
}

pub fn analyze_product(input: &ProductInput) -> ProductAnalysis {
    let norm_name = normalize_text(&input.product_name);
    let norm_desc = input
        .description
        .as_deref()
        .map(normalize_text)
        .unwrap_or_default();
    let combined = if norm_desc.is_empty() {
        norm_name.clone()
    } else {
        format!("{norm_name} {norm_desc}")
    };

    let (mut expressions, mut attributes, mut subtype) = (Vec::new(), Vec::new(), None);
    for term in COMPOUND_TERMS {
        if combined.contains(term.alias) {
            expressions.push(ExtractedExpression {
                text: term.alias.into(),
                semantic_type: term.semantic_type.into(),
                canonical: term.canonical.into(),
                confidence: 0.95,
            });
            match term.semantic_type {
                "SUBTYPE" if subtype.is_none() => subtype = Some(term.canonical.into()),
                "MATERIAL" => attributes.push(ExtractedAttribute {
                    key: "material".into(),
                    value: term.canonical.into(),
                    unit: None,
                    confidence: 0.95,
                    provenance: "terminology:compound".into(),
                }),
                "SURFACE" => attributes.push(ExtractedAttribute {
                    key: "surface_treatment".into(),
                    value: term.canonical.into(),
                    unit: None,
                    confidence: 0.93,
                    provenance: "terminology:compound".into(),
                }),
                _ => {}
            }
        }
    }
    extract_standards_and_dimensions(&combined, &mut attributes, &mut expressions);

    let name_id = infer_identity_from_text(&norm_name);
    let desc_id = if norm_desc.is_empty() {
        None
    } else {
        infer_identity_from_text(&norm_desc)
    };
    let (has_conflict, conflict_reason) = match (&name_id, &desc_id) {
        (Some((n, _)), Some((d, _))) if n != d => (
            true,
            Some(format!(
                "Name indicates '{n}' but description indicates '{d}'"
            )),
        ),
        _ => (false, None),
    };
    let (identity, family) = name_id
        .or(desc_id)
        .unwrap_or_else(|| ("Unknown Product".into(), "Unclassified".into()));
    let known = [
        "din", "iso", "m4", "m5", "m6", "m8", "m10", "m12", "combo", "black", "siyah",
    ];
    let unknown_terms = norm_name
        .split_whitespace()
        .filter(|t| {
            t.len() > 2
                && !known.contains(t)
                && !t.chars().all(|c| c.is_ascii_digit())
                && !COMPOUND_TERMS.iter().any(|c| c.alias.contains(*t))
                && !IDENTITY_TERMS.iter().any(|i| i.alias == *t)
                && !t.starts_with('m')
        })
        .map(ToString::to_string)
        .collect();

    ProductAnalysis {
        product_id: input.product_id.clone(),
        original_name: input.product_name.clone(),
        normalized_name: norm_name,
        detected_language: detect_language(&input.product_name),
        product_identity: identity,
        product_family: family,
        product_subtype: subtype,
        expressions,
        attributes,
        unknown_terms,
        has_context_conflict: has_conflict,
        conflict_reason,
    }
}
