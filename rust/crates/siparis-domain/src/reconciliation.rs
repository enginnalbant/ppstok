//! Cari running balance reconciliation, mutabakat matching, and overdue/upcoming summary.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ReconciliationSummary {
    pub total_balance: f64,
    pub total_credit: f64,
    pub total_debit: f64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MutabakatResult {
    pub diff: f64,
    pub is_reconciled: bool,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CariReportingSummary {
    pub total_debit: f64,
    pub total_credit: f64,
    pub net_balance: f64,
    pub overdue_count: u32,
    pub upcoming_count: u32,
    pub overdue_total: f64,
    pub upcoming_total: f64,
}

/// Direction encoding: `0` = Alacak (Credit, +), `1` = Borç (Debit, -).
pub fn compute_running_balances(
    amounts: &[f64],
    directions: &[u8],
    out_balances: &mut [f64],
) -> ReconciliationSummary {
    let len = amounts.len().min(directions.len()).min(out_balances.len());
    let mut running = 0.0;
    let mut total_credit = 0.0;
    let mut total_debit = 0.0;

    for i in 0..len {
        let amt = if amounts[i].is_finite() {
            amounts[i]
        } else {
            0.0
        };
        if directions[i] == 0 {
            running += amt;
            total_credit += amt;
        } else {
            running -= amt;
            total_debit += amt;
        }
        out_balances[i] = running;
    }

    ReconciliationSummary {
        total_balance: running,
        total_credit,
        total_debit,
    }
}

pub fn compute_mutabakat(our_balance: f64, supplier_balance: f64) -> MutabakatResult {
    let a = if our_balance.is_finite() {
        our_balance
    } else {
        0.0
    };
    let b = if supplier_balance.is_finite() {
        supplier_balance
    } else {
        0.0
    };
    let diff = (a.abs() - b.abs()).abs();
    MutabakatResult {
        diff,
        is_reconciled: diff < 0.01,
    }
}

/// Due flag encoding: `0` = normal, `1` = overdue (`dueDate < today`), `2` = upcoming (`today < dueDate <= +7d`).
pub fn compute_cari_reporting_summary(
    debits: &[f64],
    credits: &[f64],
    due_flags: &[u8],
) -> CariReportingSummary {
    let len = debits.len().min(credits.len()).min(due_flags.len());
    let mut total_debit = 0.0;
    let mut total_credit = 0.0;
    let mut overdue_count = 0u32;
    let mut upcoming_count = 0u32;
    let mut overdue_net = 0.0;
    let mut upcoming_net = 0.0;

    for i in 0..len {
        let d = if debits[i].is_finite() {
            debits[i]
        } else {
            0.0
        };
        let c = if credits[i].is_finite() {
            credits[i]
        } else {
            0.0
        };
        total_debit += d;
        total_credit += c;
        match due_flags[i] {
            1 => {
                overdue_count += 1;
                if c > 0.0 {
                    overdue_net += c;
                }
                if d > 0.0 {
                    overdue_net -= d;
                }
            }
            2 => {
                upcoming_count += 1;
                if c > 0.0 {
                    upcoming_net += c;
                }
                if d > 0.0 {
                    upcoming_net -= d;
                }
            }
            _ => {}
        }
    }

    CariReportingSummary {
        total_debit,
        total_credit,
        net_balance: total_credit - total_debit,
        overdue_count,
        upcoming_count,
        overdue_total: overdue_net.abs(),
        upcoming_total: upcoming_net.abs(),
    }
}
