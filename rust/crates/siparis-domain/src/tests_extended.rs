use crate::{csv_fields, inventory, purchasing, reconciliation, search, text_tools, vendor_kpi};

#[test]
fn auto_reorder_batch_detects_shortages_accurately() {
    let packed = [
        5.0, 20.0, 2.0, 3.0, 4.0, // coverage 14 < safety 20 => shortage 6
        15.0, 10.0, 0.0, 0.0, 0.0, // coverage 15 >= safety 10 => shortage 0
    ];
    let mut out = [0.0; 4];
    let count = inventory::compute_auto_reorder_batch(&packed, &mut out);
    assert_eq!(count, 1);
    assert_eq!(out, [14.0, 6.0, 15.0, 0.0]);
    assert!((inventory::compute_recommended_reorder_qty(4.0, 10.0) - 26.0).abs() < 1e-9);
}

#[test]
fn purchasing_quote_selection_and_single_supplier_optimization() {
    assert_eq!(
        purchasing::find_cheapest_quote_index(&[120.0, 95.0, 110.0]),
        Some(1)
    );
    let qtys = [10.0, 5.0];
    let fallbacks = [100.0, 200.0];
    let matrix = [
        90.0, 210.0, // supplier 0: 900 + 1050 = 1950
        85.0, 180.0, // supplier 1: 850 + 900 = 1750
        120.0, -1.0, // supplier 2: 1200 + 1000 = 2200
    ];
    let best = purchasing::select_best_single_supplier(&qtys, &fallbacks, &matrix, 3).unwrap();
    assert_eq!(best.0, 1);
    assert!((best.1 - 1750.0).abs() < 1e-9);
}

#[test]
fn cari_reporting_and_vendor_portfolio_summaries_match_erp_rules() {
    let rep = reconciliation::compute_cari_reporting_summary(
        &[200.0, 50.0, 100.0],
        &[500.0, 0.0, 300.0],
        &[1, 1, 2],
    );
    assert_eq!(rep.overdue_count, 2);
    assert_eq!(rep.upcoming_count, 1);
    assert!((rep.net_balance - 450.0).abs() < 1e-9);
    assert!((rep.overdue_total - 250.0).abs() < 1e-9);
    assert!((rep.upcoming_total - 200.0).abs() < 1e-9);

    let vp = vendor_kpi::compute_vendor_portfolio_summary(
        &[90.0, 60.0, 80.0],
        &[1.0, 5.0, 0.0],
        &[500.0, 300.0, 200.0],
    );
    assert_eq!(vp.total_count, 3);
    assert_eq!(vp.avg_otif, 77);
    assert_eq!(vp.avg_delay, 2);
    assert_eq!(vp.dependency_ratio, 80);
    assert_eq!(vp.low_perf_count, 1);
}

#[test]
fn csv_parsing_and_shipment_classification() {
    assert_eq!(
        csv_fields::detect_csv_delimiter(b"id;ad;tutar\n1;test;10"),
        b';'
    );
    assert_eq!(
        csv_fields::detect_csv_delimiter(b"id,ad,tutar\n1,test,10"),
        b','
    );
    assert_eq!(csv_fields::count_csv_fields(b"a,\"b,c\",d", b','), 3);
    assert!(csv_fields::is_international_address(
        "Berlin Almanya Export"
    ));
    assert!(!csv_fields::is_international_address("Bursa Nilüfer OSB"));
    assert_eq!(
        csv_fields::classify_shipment_delivery_status("Sevk Edildi"),
        csv_fields::SHIPMENT_DISPATCHED
    );
    assert_eq!(
        csv_fields::classify_shipment_delivery_status("Teslim Edildi"),
        csv_fields::SHIPMENT_DELIVERED
    );
}

#[test]
fn turkish_text_tools_mojibake_and_abbreviations() {
    assert_eq!(
        text_tools::transform_turkish_text("istanbul çelik", text_tools::MODE_UPPERCASE),
        "İSTANBUL ÇELİK"
    );
    assert_eq!(
        text_tools::transform_turkish_text("İSTANBUL IŞIK", text_tools::MODE_LOWERCASE),
        "istanbul ışık"
    );
    assert_eq!(
        text_tools::transform_turkish_text("İstanbul Çelik 2026!", text_tools::MODE_SLUGIFY),
        "istanbul-celik-2026"
    );
    let stats = text_tools::compute_text_stats("Merhaba\nDünya test");
    assert_eq!(stats.word_count, 3);
    assert_eq!(stats.line_count, 2);
    assert_eq!(text_tools::cari_abbreviation("Şahin Çelik A.Ş."), "SAHI");
    assert_eq!(
        search::clean_turkish_mojibake("Onayland\u{FFFD} - Teslim Edild\u{FFFD}"),
        "Onaylandı - Teslim Edildi"
    );
}
