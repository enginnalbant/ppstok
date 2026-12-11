//! Single-item and vectorized batch order financial calculations (KDV & Tevkifat).

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ItemFinancials {
    pub subtotal: f64,
    pub vat_amount: f64,
    pub with_vat: f64,
    pub tevkifat_amount: f64,
    pub net_payable: f64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct BatchFinancialSummary {
    pub total_subtotal: f64,
    pub total_vat: f64,
    pub total_with_vat: f64,
    pub total_tevkifat: f64,
    pub total_net_payable: f64,
}

fn safe_num(v: f64) -> f64 {
    if v.is_finite() {
        v
    } else {
        0.0
    }
}

pub fn compute_item_financials(
    quantity: f64,
    unit_price: f64,
    discount_rate: f64,
    vat_rate: f64,
    vat_including: bool,
    tevkifat_num: f64,
    tevkifat_den: f64,
) -> ItemFinancials {
    let qty = safe_num(quantity).max(0.0);
    let price = safe_num(unit_price).max(0.0);
    let disc = safe_num(discount_rate).clamp(0.0, 100.0);
    let vat = safe_num(vat_rate).max(0.0);

    let gross = qty * price * (1.0 - disc / 100.0);
    let (subtotal, vat_amount, with_vat) = if vat_including {
        let base = gross / (1.0 + vat / 100.0);
        (base, gross - base, gross)
    } else {
        let tax = gross * (vat / 100.0);
        (gross, tax, gross + tax)
    };

    let t_num = safe_num(tevkifat_num);
    let t_den = safe_num(tevkifat_den);
    let tevkifat_amount = if t_den > 0.0 && t_num > 0.0 && t_num <= t_den {
        vat_amount * (t_num / t_den)
    } else {
        0.0
    };

    ItemFinancials {
        subtotal,
        vat_amount,
        with_vat,
        tevkifat_amount,
        net_payable: with_vat - tevkifat_amount,
    }
}

/// Vectorized batch calculation over packed 7-tuple rows:
/// `[quantity, unit_price, discount_rate, vat_rate, vat_including, tevkifat_num, tevkifat_den]`.
pub fn compute_batch_financials(packed_rows: &[f64]) -> BatchFinancialSummary {
    let mut summary = BatchFinancialSummary {
        total_subtotal: 0.0,
        total_vat: 0.0,
        total_with_vat: 0.0,
        total_tevkifat: 0.0,
        total_net_payable: 0.0,
    };

    for row in packed_rows.as_chunks::<7>().0 {
        let f = compute_item_financials(
            row[0],
            row[1],
            row[2],
            row[3],
            row[4] != 0.0,
            row[5],
            row[6],
        );
        summary.total_subtotal += f.subtotal;
        summary.total_vat += f.vat_amount;
        summary.total_with_vat += f.with_vat;
        summary.total_tevkifat += f.tevkifat_amount;
        summary.total_net_payable += f.net_payable;
    }

    summary
}
