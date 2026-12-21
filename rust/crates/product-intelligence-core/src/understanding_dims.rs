//! Standard code (DIN/ISO) and metric dimension (M8x30 / M8) attribute extractors.

use crate::models::{ExtractedAttribute, ExtractedExpression};

pub fn extract_standards_and_dimensions(
    norm: &str,
    attrs: &mut Vec<ExtractedAttribute>,
    exprs: &mut Vec<ExtractedExpression>,
) {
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
                if !dia.is_empty()
                    && dia.chars().all(|c| c.is_ascii_digit())
                    && !len.is_empty()
                    && len.chars().all(|c| c.is_ascii_digit())
                {
                    attrs.push(ExtractedAttribute {
                        key: "diameter".into(),
                        value: format!("M{dia}"),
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
                        canonical: format!("M{dia}x{len}"),
                        confidence: 0.98,
                    });
                }
            } else if !rest.is_empty() && rest.chars().all(|c| c.is_ascii_digit()) {
                attrs.push(ExtractedAttribute {
                    key: "diameter".into(),
                    value: format!("M{rest}"),
                    unit: Some("mm".into()),
                    confidence: 0.96,
                    provenance: "regex:metric-m".into(),
                });
            }
        }
    }
}
