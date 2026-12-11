//! Purchasing quote selection and single-supplier matrix optimization.

pub fn find_cheapest_quote_index(prices: &[f64]) -> Option<usize> {
    if prices.is_empty() {
        return None;
    }
    let mut min_idx = 0usize;
    let mut min_price = if prices[0].is_finite() {
        prices[0]
    } else {
        f64::INFINITY
    };
    for (idx, &price) in prices.iter().enumerate().skip(1) {
        let p = if price.is_finite() {
            price
        } else {
            f64::INFINITY
        };
        if p < min_price {
            min_price = p;
            min_idx = idx;
        }
    }
    Some(min_idx)
}

/// Evaluates a flat `supplier_count x item_count` price matrix (row-major by supplier)
/// where negative/non-finite entries indicate a missing quote (falling back to `fallback_prices[j]` or `999_999.0`).
/// Returns `(best_supplier_index, best_total_cost)`.
pub fn select_best_single_supplier(
    quantities: &[f64],
    fallback_prices: &[f64],
    supplier_price_matrix: &[f64],
    supplier_count: usize,
) -> Option<(usize, f64)> {
    let item_count = quantities.len().min(fallback_prices.len());
    if item_count == 0
        || supplier_count == 0
        || supplier_price_matrix.len() < supplier_count * item_count
    {
        return None;
    }

    let mut best_idx = 0usize;
    let mut best_total = f64::INFINITY;

    for s in 0..supplier_count {
        let row_offset = s * item_count;
        let mut total = 0.0;
        for i in 0..item_count {
            let qty = if quantities[i].is_finite() {
                quantities[i]
            } else {
                0.0
            };
            let quoted = supplier_price_matrix[row_offset + i];
            let effective_price = if quoted.is_finite() && quoted >= 0.0 {
                quoted
            } else if fallback_prices[i].is_finite() && fallback_prices[i] > 0.0 {
                fallback_prices[i]
            } else {
                999_999.0
            };
            total += qty * effective_price;
        }
        if total < best_total {
            best_total = total;
            best_idx = s;
        }
    }

    Some((best_idx, best_total))
}
