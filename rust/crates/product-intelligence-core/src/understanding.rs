//! Stages 1-5: Normalization, compound expression extraction, attribute parsing, and identity resolution.

use crate::models::{ExtractedAttribute, ExtractedExpression, ProductAnalysis, ProductInput};
use crate::terminology::{normalize_text, COMPOUND_TERMS, IDENTITY_TERMS};

pub fn detect_language(raw: &str) -> String {
    let lower = raw.to_lowercase();
    let has_tr_chars = raw.chars().any(|c| "çğıöşüÇĞİÖŞÜ".contains(c));
    let has_tr_words = ["vida", "somun", "pul", "basli", "celik", "ahsap", "yay", "seti"]
        .iter()
        .any(|w| lower.contains(w));
    let has_en_words = ["screw", "nut", "washer", "stainless", "steel", "spring", "reformer", "pan head"]
        .iter()
        .any(|w| lower.contains(w));
    match (has_tr_chars || has_tr_words, has_en_words) {
        (true, true) => "mixed-tr-en".to_string(),
        (true, false) => "tr".to_string(),
        (false, true) => "en".to_string(),
        _ => "unknown".to_string(),
    }
}

fn infer_identity_from_text(norm: &str) -> Option<(String, String)> {
    // Prioritize accessory terms like "yay seti" / "spring set" before base machine terms ("reformer")
    if norm.contains("yay seti") || norm.contains("spring set") || norm.contains("yay ") || norm.ends_with(" yay") {
        return Some(("Accessory Spring".to_string(), "Pilates Equipment".to_string()));
    }
    if norm.contains("cadillac") {
        return Some(("Cadillac Reformer".to_string(), "Pilates Equipment".to_string()));
    }
    for entry in IDENTITY_TERMS {
        if norm.split_whitespace().any(|tok| tok == entry.alias) {
            return Some((entry.canonical.to_string(), entry.family.to_string()));
        }
    }
    None
}

fn extract_standards_and_dimensions(norm: &str, attrs: &mut Vec<ExtractedAttribute>, exprs: &mut Vec<ExtractedExpression>) {
    let tokens: Vec<&str> = norm.split_whitespace().collect();
    for (i, tok) in tokens.iter().enumerate() {
        if (*tok == "din" || *tok == "iso") && i + 1 < tokens.len() {
            let code = tokens[i + 1];
            if code.chars().all(|c| c.is_ascii_digit()) {
                let std_val = format!("{} {}", tok.to_uppercase(), code);
                attrs.push(ExtractedAttribute {
                    key: "standard".into(),
                    value: std_val.clone(),
                    unit: None,
                    confidence: 0.99,
                    provenance: "regex:standard-code".into(),
                });
                exprs.push(ExtractedExpression {
                    text: std_val.clone(),
                    semantic_type: "STANDARD".into(),
                    canonical: std_val,
                    confidence: 0.99,
                });
            }
        }
        if let Some(rest) = tok.strip_prefix('m') {
            if let Some((dia, len)) = rest.split_once('x') {
                if !dia.is_empty() && dia.chars().all(|c| c.is_ascii_digit())
                    && !len.is_empty() && len.chars().all(|c| c.is_ascii_digit())
                {
                    attrs.push(ExtractedAttribute {
                        key: "diameter".into(),
                        value: format!("M{}", dia),
                        unit: Some("mm".into()),
                        confidence: 0.98,
                        provenance: "regex:metric-mxn".into(),
                    });
                    attrs.push(ExtractedAttribute {
                        key: "length".into(),
                        value: len.to_string(),
                        unit: Some("mm".into()),
                        confidence: 0.98,
                        provenance: "regex:metric-mxn".into(),
                    });
                    exprs.push(ExtractedExpression {
                        text: tok.to_uppercase(),
                        semantic_type: "DIMENSION".into(),
                        canonical: format!("M{}x{}", dia, len),
                        confidence: 0.98,
                    });
                }
            } else if !rest.is_empty() && rest.chars().all(|c| c.is_ascii_digit()) {
                attrs.push(ExtractedAttribute {
                    key: "diameter".into(),
                    value: format!("M{}", rest),
                    unit: Some("mm".into()),
                    confidence: 0.96,
                    provenance: "regex:metric-m".into(),
                });
            }
        }
    }
}

pub fn analyze_product(input: &ProductInput) -> ProductAnalysis {
    let norm_name = normalize_text(&input.product_name);
    let norm_desc = input.description.as_deref().map(normalize_text).unwrap_or_default();
    let combined = if norm_desc.is_empty() { norm_name.clone() } else { format!("{} {}", norm_name, norm_desc) };

    let mut expressions = Vec::new();
    let mut attributes = Vec::new();
    let mut subtype: Option<String> = None;

    for term in COMPOUND_TERMS {
        if combined.contains(term.alias) {
            expressions.push(ExtractedExpression {
                text: term.alias.to_string(),
                semantic_type: term.semantic_type.to_string(),
                canonical: term.canonical.to_string(),
                confidence: 0.95,
            });
            match term.semantic_type {
                "SUBTYPE" if subtype.is_none() => subtype = Some(term.canonical.to_string()),
                "MATERIAL" => attributes.push(ExtractedAttribute {
                    key: "material".into(),
                    value: term.canonical.to_string(),
                    unit: None,
                    confidence: 0.95,
                    provenance: "terminology:compound".into(),
                }),
                "SURFACE" => attributes.push(ExtractedAttribute {
                    key: "surface_treatment".into(),
                    value: term.canonical.to_string(),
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
    let desc_id = if norm_desc.is_empty() { None } else { infer_identity_from_text(&norm_desc) };
    let (has_conflict, conflict_reason) = match (&name_id, &desc_id) {
        (Some((n_id, _)), Some((d_id, _))) if n_id != d_id => (
            true,
            Some(format!("Name indicates '{}' but description indicates '{}'", n_id, d_id)),
        ),
        _ => (false, None),
    };

    let (identity, family) = name_id
        .or(desc_id)
        .unwrap_or_else(|| ("Unknown Product".to_string(), "Unclassified".to_string()));

    let known_tokens: Vec<&str> = ["din", "iso", "m4", "m5", "m6", "m8", "m10", "m12", "combo", "black", "siyah"]
        .into_iter()
        .collect();
    let unknown_terms = norm_name
        .split_whitespace()
        .filter(|t| {
            t.len() > 2
                && !known_tokens.contains(t)
                && !t.chars().all(|c| c.is_ascii_digit())
                && !COMPOUND_TERMS.iter().any(|c| c.alias.contains(*t))
                && !IDENTITY_TERMS.iter().any(|i| i.alias == *t)
                && !t.starts_with('m')
        })
        .map(|s| s.to_string())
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
