//! Vendor OTIF, average delay, grade classification, and Cari portfolio KPI summary.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct VendorPortfolioSummary {
    pub total_count: u32,
    pub avg_otif: u32,
    pub avg_delay: i32,
    pub total_spend: f64,
    pub dependency_ratio: u32,
    pub low_perf_count: u32,
}

pub fn compute_otif_score(
    on_time: u32,
    in_full: u32,
    total_deliveries: u32,
    total_items: u32,
) -> u32 {
    if total_deliveries == 0 && total_items == 0 {
        return 100;
    }
    let ot_rate = if total_deliveries > 0 {
        (on_time as f64 / total_deliveries as f64) * 100.0
    } else {
        100.0
    };
    let if_rate = if total_items > 0 {
        (in_full as f64 / total_items as f64) * 100.0
    } else {
        100.0
    };
    (ot_rate * 0.6 + if_rate * 0.4).round().clamp(0.0, 100.0) as u32
}

pub fn compute_avg_delay(
    delayed_days_sum: i32,
    total_deliveries: u32,
    on_time_deliveries: u32,
) -> i32 {
    let delayed_count = total_deliveries.saturating_sub(on_time_deliveries);
    if delayed_count == 0 {
        0
    } else {
        (delayed_days_sum as f64 / delayed_count as f64).round() as i32
    }
}

/// Returns grade code: 0 = A (>=85), 1 = B (>=70), 2 = C (<70).
pub fn classify_vendor_grade(otif_score: u32) -> u32 {
    if otif_score >= 85 {
        0
    } else if otif_score >= 70 {
        1
    } else {
        2
    }
}

pub fn compute_vendor_portfolio_summary(
    otifs: &[f64],
    delays: &[f64],
    spends: &[f64],
) -> VendorPortfolioSummary {
    let n = otifs.len().min(delays.len()).min(spends.len());
    if n == 0 {
        return VendorPortfolioSummary {
            total_count: 0,
            avg_otif: 100,
            avg_delay: 0,
            total_spend: 0.0,
            dependency_ratio: 0,
            low_perf_count: 0,
        };
    }

    let mut total_otif = 0.0;
    let mut total_delay = 0.0;
    let mut total_spend = 0.0;
    let mut low_perf = 0u32;

    for i in 0..n {
        let o = if otifs[i].is_finite() { otifs[i] } else { 0.0 };
        let d = if delays[i].is_finite() {
            delays[i]
        } else {
            0.0
        };
        let s = if spends[i].is_finite() {
            spends[i]
        } else {
            0.0
        };
        total_otif += o;
        total_delay += d;
        total_spend += s;
        if o < 75.0 {
            low_perf += 1;
        }
    }

    let top_two = spends.first().copied().unwrap_or(0.0) + spends.get(1).copied().unwrap_or(0.0);
    let dependency_ratio = if total_spend > 0.0 {
        ((top_two / total_spend) * 100.0).round().clamp(0.0, 100.0) as u32
    } else {
        0
    };

    VendorPortfolioSummary {
        total_count: n as u32,
        avg_otif: (total_otif / n as f64).round().max(0.0) as u32,
        avg_delay: (total_delay / n as f64).round() as i32,
        total_spend,
        dependency_ratio,
        low_perf_count: low_perf,
    }
}
