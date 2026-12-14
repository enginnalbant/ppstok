//! Comprehensive unit tests for aisrp-core engines.

use crate::*;
use std::collections::BTreeMap;

fn mk_prod(
    t: &str,
    pid: &str,
    code: &str,
    name: &str,
    mpn: Option<&str>,
    al: &[&str],
) -> CatalogProduct {
    CatalogProduct {
        tenant_id: t.into(),
        product_id: pid.into(),
        product_code: code.into(),
        product_name: name.into(),
        mpn: mpn.map(str::to_string),
        unit: "ADET".into(),
        aliases: al.iter().map(|s| (*s).into()).collect(),
        ..Default::default()
    }
}

fn sample_index() -> ResolverIndex {
    ResolverIndex {
        identifiers: vec![ProductIdentifier {
            id: "id-1".into(),
            tenant_id: "t1".into(),
            product_id: "p-bolt".into(),
            scheme: "EAN".into(),
            raw_value: "8690000000012".into(),
            canonical_value: "8690000000012".into(),
            source: "import".into(),
            verification_status: VerificationStatus::Verified,
            is_primary: true,
            is_active: true,
        }],
        products: vec![
            mk_prod(
                "t1",
                "p-bolt",
                "BLT-M8-50",
                "Paslanmaz Çelik Civata M8 50mm",
                Some("DIN933-M8"),
                &["M8 Inox Civata"],
            ),
            mk_prod("t1", "p-nut", "SOM-M8", "Galvaniz Somun M8", None, &[]),
            mk_prod("t2", "p-t2", "BLT-M8-50", "Tenant 2 Secret Bolt", None, &[]),
        ],
    }
}

fn ev(id: &str, seq: u64, src: &str, raw: &str, sn: Option<&str>) -> RecognitionEvent {
    RecognitionEvent {
        event_id: id.into(),
        session_id: "s1".into(),
        sequence: seq,
        source: src.into(),
        raw_value: raw.into(),
        serial_number: sn.map(str::to_string),
        ..Default::default()
    }
}

#[test]
fn test_mod10_and_gs1_and_qr_safety() {
    assert!(verify_mod10_gtin("8690000000012") && !verify_mod10_gtin("8690000000019"));
    assert!(verify_mod10_gtin("08690000000029"));
    let gs1 = parse_gs1_128("(01)08690000000012(17)271231(10)LOT42(21)SN99").expect("gs1");
    assert_eq!(gs1.gtin.as_deref(), Some("08690000000012"));
    assert_eq!(gs1.batch_lot.as_deref(), Some("LOT42"));
    assert_eq!(gs1.expiration_date.as_deref(), Some("2027-12-31"));
    assert_eq!(gs1.serial_number.as_deref(), Some("SN99"));

    let dl = parse_gs1_digital_link("https://id.gs1.org/01/08690000000012/10/B9/21/S7?17=280115")
        .expect("dl");
    assert_eq!(dl.serial_number.as_deref(), Some("S7"));
    assert_eq!(dl.expiration_date.as_deref(), Some("2028-01-15"));

    let qr_url = classify_qr("https://vendor.example.com/item/42");
    assert_eq!(qr_url.kind, QrPayloadKind::ProductUrl);
    assert!(!qr_url.allow_auto_navigate);
    let qr_xss = classify_qr("javascript:alert(1)");
    assert!(!qr_xss.valid && !qr_xss.allow_auto_navigate);
}

#[test]
fn test_multistage_resolver_and_tenant_isolation() {
    let idx = sample_index();
    let res = |t, e| idx.resolve(t, &e);
    assert_eq!(
        res("t1", ev("e0", 1, "barcode", "8690000000019", None)).status,
        ResolutionStatus::InvalidInput
    );
    let ean = res("t1", ev("e1", 2, "barcode", "8690000000012", None));
    assert_eq!(ean.status, ResolutionStatus::ExactMatch);
    assert_eq!(ean.match_stage, Some(MatchStage::ExactIdentifier));
    assert_eq!(
        res("t1", ev("e2", 3, "manual", "DIN933-M8", None)).match_stage,
        Some(MatchStage::ExactSkuMpn)
    );
    assert_eq!(
        res("t1", ev("e3", 4, "manual", "m8 inox civata", None)).match_stage,
        Some(MatchStage::AliasHistorical)
    );
    let fz = res(
        "t1",
        ev("e4", 5, "ocr", "Paslanmaz Celik Civata M8 50mm", None),
    );
    assert_eq!(fz.status, ResolutionStatus::ProbableMatch);
    assert_eq!(fz.matched_product_id.as_deref(), Some("p-bolt"));
    assert_eq!(
        res("t2", ev("e5", 6, "barcode", "8690000000012", None)).status,
        ResolutionStatus::Unmatched
    );
}

#[test]
fn test_knowledge_graph_governance_and_bfs() {
    let mut g = KnowledgeGraphStore::default();
    for id in ["n1", "n2"] {
        g.upsert_node(KnowledgeNode {
            id: id.into(),
            tenant_id: "t1".into(),
            node_type: "Product".into(),
            entity_id: id.into(),
            label: id.into(),
            properties: BTreeMap::new(),
        });
    }
    let mk = |rel: &str, src: &str, st| KnowledgeEdge {
        id: format!("e-{rel}"),
        tenant_id: "t1".into(),
        from_node_id: "n1".into(),
        relation_type: rel.into(),
        to_node_id: "n2".into(),
        source: src.into(),
        confidence: 0.9,
        verification_status: st,
    };
    assert!(g
        .add_edge(mk("SIMILAR_TO", "ai_auto:emb", VerificationStatus::Pending))
        .is_ok());
    assert!(g
        .add_edge(mk(
            "SUBSTITUTE_FOR",
            "ai_auto:sim",
            VerificationStatus::Pending
        ))
        .is_err());
    assert!(g
        .promote_similarity_to_substitute("t1", "n1", "n2", None)
        .is_err());
    assert!(g
        .promote_similarity_to_substitute("t1", "n1", "n2", Some("eng-1"))
        .is_ok());
    let hits = g.traverse_bfs("t1", "n1", 2, Some(&["SUBSTITUTE_FOR"]), true);
    assert_eq!(hits.len(), 1);
    assert_eq!(hits[0].node.id, "n2");
}

#[test]
fn test_session_sequence_idempotency_and_duplicate_policies() {
    let idx = sample_index();
    let e1 = ev("ev-1", 1, "barcode", "8690000000012", None);
    let r1 = idx.resolve("t1", &e1);
    let go =
        |s: &mut ScanSession, e| ScanSessionEngine::apply_event(s, e, r1.clone(), "ADET").outcome;

    let mut s = ScanSessionEngine::create_session(
        "s1".into(),
        "t1".into(),
        ScanSessionMode::Sequential,
        DuplicatePolicy::QuantityAccumulation,
    );
    assert_eq!(go(&mut s, e1.clone()), EventOutcome::Accepted);
    assert_eq!(go(&mut s, e1), EventOutcome::DuplicateEventId);
    assert_eq!(
        go(&mut s, ev("st", 1, "barcode", "8690000000012", None)),
        EventOutcome::StaleSequence
    );
    assert_eq!(
        go(&mut s, ev("ev-2", 2, "barcode", "8690000000012", None)),
        EventOutcome::Accepted
    );
    assert_eq!(s.items[0].quantity, 2.0);

    let mut ser = ScanSessionEngine::create_session(
        "s2".into(),
        "t1".into(),
        ScanSessionMode::Sequential,
        DuplicatePolicy::SerializedItem,
    );
    assert_eq!(
        go(&mut ser, ev("sn0", 1, "barcode", "8690000000012", None)),
        EventOutcome::DuplicatePolicyBlocked
    );
    assert_eq!(
        go(
            &mut ser,
            ev("sn1", 2, "barcode", "8690000000012", Some("SN-1"))
        ),
        EventOutcome::Accepted
    );
    assert_eq!(
        go(
            &mut ser,
            ev("sn2", 3, "barcode", "8690000000012", Some("SN-1"))
        ),
        EventOutcome::DuplicatePolicyBlocked
    );
    assert!(ScanSessionEngine::complete_session(&mut ser, "RECEIVE").is_ok());
}

#[test]
fn test_learning_feedback_outbox_and_model_rollback() {
    let mut learning = LearningEngine::bootstrap_default_models();
    let fb = FeedbackRecord {
        id: "fb-1".into(),
        tenant_id: "t1".into(),
        event_id: Some("ev-1".into()),
        original_input: "M8 Paslanmaz".into(),
        recognition_output: "unmatched".into(),
        candidate_product_ids: vec!["p-bolt".into()],
        selected_product_id: Some("p-bolt".into()),
        added_alias: Some("M8 Paslanmaz".into()),
        verification_status: VerificationStatus::Verified,
        model_version: "2.1.0".into(),
        reason: "Verified".into(),
    };
    let a = learning.record_feedback(fb.clone());
    assert!(a.accepted && a.promoted_alias.as_deref() == Some("m8 paslanmaz"));
    assert!(learning.record_feedback(fb).deduplicated);
    assert_eq!(
        learning
            .rollback_model("mdl-rerank-v2")
            .expect("rb")
            .version,
        "2.0.0"
    );

    let mut outbox = SyncOutboxWorker::new(2);
    let job = OutboxJob {
        id: "ob-1".into(),
        tenant_id: "t1".into(),
        aggregate_id: "p-bolt".into(),
        event_type: "ALIAS_PROMOTED".into(),
        payload: serde_json::json!({ "alias": "m8 paslanmaz" }),
        idempotency_key: "key-1".into(),
        status: "pending".into(),
        retries: 0,
        last_error: None,
    };
    assert!(outbox.enqueue(job.clone()) && !outbox.enqueue(job));
    assert_eq!(outbox.process_pending(|_| Ok(())).completed, 1);
}
