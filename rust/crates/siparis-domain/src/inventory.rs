//! Inventory valuation, consumption forecasting, trend bar scaling, and auto-reorder batching.

pub fn compute_inventory_valuation(quantities: &[f64], unit_prices: &[f64]) -> f64 {
    let len = quantities.len().min(unit_prices.len());
    let mut total = 0.0;
    for i in 0..len {
        let q = quantities[i];
        let p = unit_prices[i];
        if q.is_finite() && p.is_finite() && q > 0.0 && p > 0.0 {
            total += q * p;
        }
    }
    total
}

pub fn compute_consumption_forecast(m0: f64, m1: f64, m2: f64) -> [f64; 3] {
    let s0 = if m0.is_finite() { m0 } else { 0.0 };
    let s1 = if m1.is_finite() { m1 } else { 0.0 };
    let s2 = if m2.is_finite() { m2 } else { 0.0 };
    let avg = (s0 + s1 + s2) / 3.0;
    let slope = (s2 - s0) / 2.0;
    [
        (avg + slope * 0.5).round().max(0.0),
        (avg + slope * 1.0).round().max(0.0),
        (avg + slope * 1.5).round().max(0.0),
    ]
}

pub fn compute_trend_heights(quantities: &[f64], out_heights: &mut [u32]) -> usize {
    let len = quantities.len().min(out_heights.len());
    if len == 0 {
        return 0;
    }
    let mut max_qty = 1.0_f64;
    for &q in &quantities[..len] {
        if q.is_finite() && q > max_qty {
            max_qty = q;
        }
    }
    for i in 0..len {
        let q = if quantities[i].is_finite() {
            quantities[i]
        } else {
            0.0
        };
        out_heights[i] = if q > 0.0 {
            ((q / max_qty) * 100.0).round().max(12.0) as u32
        } else {
            6
        };
    }
    len
}

pub fn compute_recommended_reorder_qty(current_stock: f64, safety_stock: f64) -> f64 {
    let cur = if current_stock.is_finite() {
        current_stock
    } else {
        0.0
    };
    let safe = if safety_stock.is_finite() {
        safety_stock
    } else {
        0.0
    };
    let target = if safe > 0.0 { safe * 3.0 } else { 10.0 };
    (target - cur).max(1.0)
}

/// Vectorized auto-reorder engine.
/// Input rows packed as 5-tuples: `[current_stock, safety_stock, req_qty, planned_qty, pending_order_qty]`.
/// Output writes 2-tuples per SKU: `[total_coverage, shortage_qty]` (where `shortage_qty > 0.0` triggers a proposal).
pub fn compute_auto_reorder_batch(packed_skus: &[f64], out_pairs: &mut [f64]) -> usize {
    let mut triggered = 0usize;
    for (row, out) in packed_skus
        .as_chunks::<5>()
        .0
        .iter()
        .zip(out_pairs.as_chunks_mut::<2>().0.iter_mut())
    {
        let current = if row[0].is_finite() { row[0] } else { 0.0 };
        let safety = if row[1].is_finite() { row[1] } else { 0.0 };
        let req = if row[2].is_finite() { row[2] } else { 0.0 };
        let planned = if row[3].is_finite() { row[3] } else { 0.0 };
        let pending = if row[4].is_finite() { row[4] } else { 0.0 };

        let coverage = current + req + planned + pending;
        let shortage = if coverage < safety {
            triggered += 1;
            safety - coverage
        } else {
            0.0
        };
        out[0] = coverage;
        out[1] = shortage;
    }
    triggered
}
