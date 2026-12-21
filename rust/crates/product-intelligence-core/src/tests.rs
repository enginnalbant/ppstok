//! Mandatory Scenario A-G, Learning Isolation, and Rollback Tests for product-intelligence-core.

use crate::discovery::{rollback_categories, CategoryVersionSnapshot};
use crate::evaluation::run_evaluation_benchmark;
use crate::learning_graph::{FeedbackEvent, LearningMemory};
use crate::models::{CategoryLifecycleState, PolicyConfig, ProductInput};
use crate::terminology::default_taxonomy;
use crate::understanding::analyze_product;

#[test]
fn mandatory_scenarios_a_through_g_all_pass() {
    let report = run_evaluation_benchmark(&PolicyConfig::default());
    for sc in &report.scenarios {
        assert!(
            sc.passed,
            "Scenario {} ({}) failed: {}",
            sc.scenario_code, sc.title, sc.summary
        );
    }
    assert_eq!(report.false_category_creation_rate, 0.0);
    assert_eq!(report.conflict_detection_rate, 1.0);
}

#[test]
fn extracts_structured_attributes_from_turkish_din_screw() {
    let input = ProductInput {
        product_id: "p1".into(),
        product_name: "Bombe Başlı Paslanmaz Çelik Vida M8x30 DIN 7985".into(),
        description: None,
        sku: Some("VD-M8-30".into()),
        barcode: None,
        brand: None,
        manufacturer: None,
        existing_category: None,
    };
    let a = analyze_product(&input);
    assert_eq!(a.product_identity, "Screw");
    assert_eq!(a.product_family, "Fasteners");
    assert_eq!(a.product_subtype.as_deref(), Some("Pan Head Screw"));
    assert!(a
        .attributes
        .iter()
        .any(|x| x.key == "material" && x.value == "Stainless Steel"));
    assert!(a
        .attributes
        .iter()
        .any(|x| x.key == "diameter" && x.value == "M8"));
    assert!(a
        .attributes
        .iter()
        .any(|x| x.key == "length" && x.value == "30"));
    assert!(a
        .attributes
        .iter()
        .any(|x| x.key == "standard" && x.value == "DIN 7985"));
}

#[test]
fn learning_memory_isolates_verified_from_rejected() {
    let mut mem = LearningMemory::default();
    mem.record_feedback(
        FeedbackEvent {
            id: "fb-1".into(),
            product_id: "p-1".into(),
            original_category: Some("Washers".into()),
            user_decision: "CORRECTED".into(),
            corrected_category: Some("Nuts".into()),
            reason: Some("DIN 934 denotes hex nut".into()),
            model_version: "v1".into(),
            rule_version: "r1".into(),
            timestamp: "2026-12-11T10:00:00Z".into(),
        },
        "Nut",
    );
    mem.record_feedback(
        FeedbackEvent {
            id: "fb-2".into(),
            product_id: "p-2".into(),
            original_category: Some("Bearings".into()),
            user_decision: "REJECTED".into(),
            corrected_category: None,
            reason: Some("False match".into()),
            model_version: "v1".into(),
            rule_version: "r1".into(),
            timestamp: "2026-12-11T10:01:00Z".into(),
        },
        "Unknown Product",
    );
    assert_eq!(mem.verified_count(), 1);
    assert_eq!(mem.rejected_suggestions.len(), 1);
}

#[test]
fn category_rollback_restores_previous_version_snapshot() {
    let v1 = default_taxonomy();
    let mut v2 = v1.clone();
    v2[0].lifecycle_state = CategoryLifecycleState::Archived;
    let snaps = vec![
        CategoryVersionSnapshot {
            version: 1,
            timestamp: "t1".into(),
            reason: "init".into(),
            categories: v1,
        },
        CategoryVersionSnapshot {
            version: 2,
            timestamp: "t2".into(),
            reason: "archive".into(),
            categories: v2,
        },
    ];
    let restored = rollback_categories(&snaps, 1).expect("v1 snapshot exists");
    assert_eq!(restored[0].lifecycle_state, CategoryLifecycleState::Active);
}
