//! Order delivery status classification and fulfillment percentage engine.

pub const STATUS_OPEN: u32 = 0;
pub const STATUS_PARTIAL: u32 = 1;
pub const STATUS_COMPLETED: u32 = 2;
pub const STATUS_CANCELLED: u32 = 3;

const EPSILON: f64 = 0.0001;

pub fn classify_order_status(
    cancelled: bool,
    is_closed: bool,
    marked_completed: bool,
    ordered_qtys: &[f64],
    received_qtys: &[f64],
) -> u32 {
    if cancelled {
        return STATUS_CANCELLED;
    }
    if is_closed || marked_completed {
        return STATUS_COMPLETED;
    }
    let len = ordered_qtys.len().min(received_qtys.len());
    if len == 0 {
        return STATUS_OPEN;
    }

    let mut total_ordered = 0.0;
    let mut total_received = 0.0;
    let mut all_fulfilled = true;

    for i in 0..len {
        let ordered = if ordered_qtys[i].is_finite() {
            ordered_qtys[i]
        } else {
            0.0
        };
        let received = if received_qtys[i].is_finite() {
            received_qtys[i]
        } else {
            0.0
        };
        total_ordered += ordered;
        total_received += received;
        if ordered > 0.0 && received < ordered - EPSILON {
            all_fulfilled = false;
        }
    }

    if total_ordered <= 0.0 || total_received <= 0.0 {
        STATUS_OPEN
    } else if all_fulfilled {
        STATUS_COMPLETED
    } else {
        STATUS_PARTIAL
    }
}

pub fn compute_order_fulfillment_pct(ordered_qtys: &[f64], received_qtys: &[f64]) -> u32 {
    let len = ordered_qtys.len().min(received_qtys.len());
    let mut total_ordered = 0.0;
    let mut capped_received = 0.0;

    for i in 0..len {
        let ord = if ordered_qtys[i].is_finite() {
            ordered_qtys[i].max(0.0)
        } else {
            0.0
        };
        let rec = if received_qtys[i].is_finite() {
            received_qtys[i].max(0.0)
        } else {
            0.0
        };
        total_ordered += ord;
        capped_received += rec.min(ord);
    }

    if total_ordered <= 0.0 {
        0
    } else {
        ((capped_received / total_ordered) * 100.0)
            .round()
            .clamp(0.0, 100.0) as u32
    }
}

pub fn compute_aggregate_fulfillment_ratio(ordered_qtys: &[f64], received_qtys: &[f64]) -> u32 {
    let len = ordered_qtys.len().min(received_qtys.len());
    let mut total_ordered = 0.0;
    let mut total_received = 0.0;

    for i in 0..len {
        let ord = if ordered_qtys[i].is_finite() {
            ordered_qtys[i].max(0.0)
        } else {
            0.0
        };
        let rec = if received_qtys[i].is_finite() {
            received_qtys[i].max(0.0)
        } else {
            0.0
        };
        total_ordered += ord;
        total_received += rec;
    }

    if total_ordered <= 0.0 {
        100
    } else {
        ((total_received / total_ordered) * 100.0)
            .clamp(0.0, 100.0)
            .round() as u32
    }
}
