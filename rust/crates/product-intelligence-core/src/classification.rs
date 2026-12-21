//! Stages 7-9: Candidate category ranking, hierarchy checks, conflict blocking, and confidence governance.

use crate::models::{
    CategoryCandidateScore, CategoryLifecycleState, CategoryNode, ClassificationResult,
    ConfidenceBreakdown, DecisionAction, PolicyConfig, ProductInput,
};
use crate::semantic::hybrid_similarity;
use crate::understanding::analyze_product;

pub fn classify_product(
    input: &ProductInput,
    categories: &[CategoryNode],
    policy: &PolicyConfig,
) -> ClassificationResult {
    let analysis = analyze_product(input);
    let query_sig = format!(
        "{} {} {} {}",
        analysis.product_identity,
        analysis.product_family,
        analysis.product_subtype.as_deref().unwrap_or(""),
        analysis.normalized_name
    );

    let mut candidates: Vec<CategoryCandidateScore> = categories
        .iter()
        .filter(|c| {
            matches!(
                c.lifecycle_state,
                CategoryLifecycleState::Active
                    | CategoryLifecycleState::Monitored
                    | CategoryLifecycleState::Approved
            )
        })
        .map(|cat| score_category(&analysis, &query_sig, cat))
        .collect();

    candidates.sort_by(|a, b| b.score.total_cmp(&a.score));

    let top = candidates.first().cloned();
    let identity_conf = if analysis.product_identity == "Unknown Product" {
        0.25
    } else if analysis.has_context_conflict {
        0.55
    } else {
        0.98
    };
    let attr_conf = if analysis.attributes.is_empty() {
        0.72
    } else {
        analysis
            .attributes
            .iter()
            .map(|a| a.confidence)
            .sum::<f64>()
            / (analysis.attributes.len() as f64)
    };
    let cat_match = top.as_ref().map(|c| c.score).unwrap_or(0.0);
    let raw_overall = (0.40 * identity_conf + 0.45 * cat_match + 0.15 * attr_conf).clamp(0.0, 0.99);
    let overall = if analysis.has_context_conflict {
        raw_overall.min(0.72)
    } else {
        raw_overall
    };

    let (decision, requires_review) =
        if analysis.has_context_conflict && policy.block_auto_on_conflict {
            (DecisionAction::HumanReviewRequired, true)
        } else if overall >= policy.auto_approve_min && cat_match >= 0.85 {
            (DecisionAction::AutoApprovalEligible, false)
        } else if overall >= policy.recommend_min && cat_match >= 0.70 {
            (DecisionAction::Recommendation, true)
        } else if overall >= policy.review_min && cat_match >= 0.50 {
            (DecisionAction::HumanReviewRequired, true)
        } else {
            (DecisionAction::Unclassified, true)
        };

    let mut evidence = vec![format!(
        "Identity resolved as '{}' in family '{}'",
        analysis.product_identity, analysis.product_family
    )];
    if let Some(sub) = &analysis.product_subtype {
        evidence.push(format!("Detected technical subtype '{}'", sub));
    }
    if let Some(reason) = &analysis.conflict_reason {
        evidence.push(format!("CONFLICT_BLOCK: {}", reason));
    }
    if let Some(best) = &top {
        evidence.extend(best.matched_signals.clone());
    }

    let chosen = if decision == DecisionAction::Unclassified {
        None
    } else {
        top.clone()
    };
    let alternatives = candidates.into_iter().skip(1).take(3).collect();

    ClassificationResult {
        product_id: analysis.product_id,
        product_identity: analysis.product_identity,
        product_family: analysis.product_family,
        product_subtype: analysis.product_subtype,
        proposed_category_id: chosen.as_ref().map(|c| c.category_id.clone()),
        proposed_category: chosen.as_ref().map(|c| c.category_name.clone()),
        category_path: chosen.map(|c| c.category_path).unwrap_or_default(),
        attributes: analysis.attributes,
        confidence: ConfidenceBreakdown {
            overall: round2(overall),
            identity: round2(identity_conf),
            category_match: round2(cat_match),
            attribute_extraction: round2(attr_conf),
        },
        decision,
        requires_review,
        conflict_detected: analysis.has_context_conflict,
        evidence,
        alternatives,
        model_version: "pi-rust-hybrid-v1.0.0".to_string(),
        rule_version: policy.rule_version.clone(),
        inference_tier: if analysis.has_context_conflict {
            "Tier-5-LLM-Or-Human-Review".to_string()
        } else if cat_match >= 0.85 {
            "Tier-2-Terminology-And-Semantic".to_string()
        } else {
            "Tier-3-Hybrid-Retrieval".to_string()
        },
    }
}

fn score_category(
    analysis: &crate::models::ProductAnalysis,
    query_sig: &str,
    cat: &CategoryNode,
) -> CategoryCandidateScore {
    let mut signals = Vec::new();
    let mut score = 0.0_f64;
    let id_match = cat
        .expected_identities
        .iter()
        .any(|i| i.eq_ignore_ascii_case(&analysis.product_identity));
    let fam_match = cat
        .expected_family
        .eq_ignore_ascii_case(&analysis.product_family);
    if id_match {
        score += 0.52;
        signals.push(format!(
            "Identity '{}' matches category expectations",
            analysis.product_identity
        ));
    }
    if fam_match {
        score += 0.22;
        signals.push(format!(
            "Product family '{}' aligns with hierarchy",
            analysis.product_family
        ));
    }
    if let Some(sub) = &analysis.product_subtype {
        if cat
            .name
            .to_lowercase()
            .contains(sub.to_lowercase().split_whitespace().next().unwrap_or(""))
            || sub
                .to_lowercase()
                .contains(cat.name.to_lowercase().trim_end_matches('s'))
        {
            score += 0.22;
            signals.push(format!("Subtype '{}' directly matches '{}'", sub, cat.name));
        }
    }
    let cat_sig = format!("{} {} {}", cat.name, cat.path.join(" "), cat.description);
    let sim = hybrid_similarity(query_sig, &cat_sig);
    score += sim * 0.14;
    let rejection_reason = if !id_match {
        Some(format!(
            "Identity mismatch: '{}' not in {:?}",
            analysis.product_identity, cat.expected_identities
        ))
    } else {
        None
    };
    CategoryCandidateScore {
        category_id: cat.id.clone(),
        category_name: cat.name.clone(),
        category_path: cat.path.clone(),
        score: round2(score.clamp(0.0, 0.99)),
        matched_signals: signals,
        rejection_reason,
    }
}

fn round2(val: f64) -> f64 {
    (val * 100.0).round() / 100.0
}
