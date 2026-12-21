use crate::{currency, financial, inventory, order_status, reconciliation, search, vendor_kpi};

#[test]
fn currency_and_number_parsing_matches_turkish_and_us_formats() {
    assert!((currency::convert_to_try(100.0, 0) - 100.0).abs() < 1e-9);
    assert!((currency::convert_to_try(10.0, 1) - 340.0).abs() < 1e-9);
    assert!((currency::convert_to_try(10.0, 2) - 370.0).abs() < 1e-9);
    assert!(currency::convert_to_try(50.0, 99).is_nan());
    assert!((currency::parse_safe_number("1.250,50", 0.0) - 1250.5).abs() < 1e-9);
    assert!((currency::parse_safe_number("1,234.56", 0.0) - 1234.56).abs() < 1e-9);
    assert!((currency::parse_safe_number("1,234,567.89", 0.0) - 1234567.89).abs() < 1e-9);
    assert!((currency::parse_safe_number("0,125", 0.0) - 0.125).abs() < 1e-9);
    assert!((currency::parse_safe_number("42,75", 0.0) - 42.75).abs() < 1e-9);
    assert!((currency::parse_safe_number("1,234", -1.0) - -1.0).abs() < 1e-9);
    assert!((currency::parse_safe_number("1.234", -1.0) - -1.0).abs() < 1e-9);
    assert!(
        (currency::parse_localized_number("1.234", currency::LOCALE_TR, -1.0) - 1234.0).abs()
            < 1e-9
    );
    assert!(
        (currency::parse_localized_number("1,234", currency::LOCALE_EN, -1.0) - 1234.0).abs()
            < 1e-9
    );
    assert!((currency::parse_safe_number("12abc34", -1.0) - -1.0).abs() < 1e-9);
    assert!((currency::parse_safe_number("abc", 9.5) - 9.5).abs() < 1e-9);
}

#[test]
fn financial_breakdown_and_batch_aggregation_handle_kdv_and_tevkifat() {
    let excl = financial::compute_item_financials(10.0, 100.0, 10.0, 20.0, false, 5.0, 10.0);
    assert!((excl.subtotal - 900.0).abs() < 1e-6);
    assert!((excl.vat_amount - 180.0).abs() < 1e-6);
    assert!((excl.with_vat - 1080.0).abs() < 1e-6);
    assert!((excl.tevkifat_amount - 90.0).abs() < 1e-6);
    assert!((excl.net_payable - 990.0).abs() < 1e-6);

    let incl = financial::compute_item_financials(1.0, 120.0, 0.0, 20.0, true, 9.0, 10.0);
    assert!((incl.subtotal - 100.0).abs() < 1e-6);
    assert!((incl.vat_amount - 20.0).abs() < 1e-6);
    assert!((incl.net_payable - 102.0).abs() < 1e-6);

    let packed = [
        10.0, 100.0, 10.0, 20.0, 0.0, 5.0, 10.0, 1.0, 120.0, 0.0, 20.0, 1.0, 9.0, 10.0,
    ];
    let batch = financial::compute_batch_financials(&packed);
    assert!((batch.total_subtotal - 1000.0).abs() < 1e-6);
    assert!((batch.total_vat - 200.0).abs() < 1e-6);
    assert!((batch.total_net_payable - 1092.0).abs() < 1e-6);
}

#[test]
fn order_status_and_fulfillment_prevent_over_delivery_masking() {
    let ordered = [10.0, 10.0];
    let received = [15.0, 5.0];
    assert_eq!(
        order_status::classify_order_status(false, false, false, &ordered, &received),
        order_status::STATUS_PARTIAL
    );
    assert_eq!(
        order_status::compute_order_fulfillment_pct(&ordered, &received),
        75
    );
    assert_eq!(
        order_status::classify_order_status(true, false, false, &ordered, &received),
        order_status::STATUS_CANCELLED
    );
    assert_eq!(
        order_status::compute_aggregate_fulfillment_ratio(&[100.0, 50.0], &[75.0, 25.0]),
        67
    );
}

#[test]
fn inventory_valuation_forecast_and_vendor_kpi_calculations() {
    let total = inventory::compute_inventory_valuation(&[10.0, 5.0, -2.0], &[20.0, 30.0, 100.0]);
    assert!((total - 350.0).abs() < 1e-9);
    assert_eq!(
        inventory::compute_consumption_forecast(10.0, 20.0, 30.0),
        [25.0, 30.0, 35.0]
    );
    let mut heights = [0u32; 3];
    inventory::compute_trend_heights(&[0.0, 50.0, 100.0], &mut heights);
    assert_eq!(heights, [6, 50, 100]);

    assert_eq!(vendor_kpi::compute_otif_score(8, 9, 10, 10), 84);
    assert_eq!(vendor_kpi::compute_avg_delay(12, 10, 6), 3);
    assert_eq!(vendor_kpi::classify_vendor_grade(85), 0);
    assert_eq!(vendor_kpi::classify_vendor_grade(70), 1);
    assert_eq!(vendor_kpi::classify_vendor_grade(69), 2);
}

#[test]
fn turkish_search_and_reconciliation_balances_work() {
    assert_eq!(search::score_match("İstanbul Çelik", "istanbul celik"), 100);
    assert_eq!(search::score_match("Şişli Depo", "sis"), 90);
    assert_eq!(search::score_match("Bursa Üretim", "uretim"), 75);
    assert_eq!(search::score_match("Çelik Levha 2mm", "levha celik"), 60);

    let mut out = [0.0; 3];
    let sum =
        reconciliation::compute_running_balances(&[1000.0, 400.0, 250.0], &[0, 1, 0], &mut out);
    assert_eq!(out, [1000.0, 600.0, 850.0]);
    assert!((sum.total_balance - 850.0).abs() < 1e-9);
    assert!(reconciliation::compute_mutabakat(850.0, 850.004).is_reconciled);
}
