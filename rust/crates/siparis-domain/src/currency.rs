//! Currency conversion and Turkish/US safe numeric parsing.

pub const USD_TO_TRY: f64 = 34.0;
pub const EUR_TO_TRY: f64 = 37.0;

pub fn convert_to_try(amount: f64, currency_code: u32) -> f64 {
    if !amount.is_finite() {
        return 0.0;
    }
    match currency_code {
        1 => amount * USD_TO_TRY,
        2 => amount * EUR_TO_TRY,
        _ => amount,
    }
}

pub fn parse_safe_number(raw: &str, fallback: f64) -> f64 {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return fallback;
    }

    let mut cleaned = String::with_capacity(trimmed.len());
    for ch in trimmed.chars() {
        if ch.is_ascii_digit() || matches!(ch, '.' | ',' | '-' | '+') {
            cleaned.push(ch);
        }
    }
    if cleaned.is_empty() {
        return fallback;
    }

    let normalized = if cleaned.contains(',') && cleaned.contains('.') {
        let last_comma = cleaned.rfind(',').unwrap_or(0);
        let last_dot = cleaned.rfind('.').unwrap_or(0);
        if last_comma > last_dot {
            cleaned.replace('.', "").replace(',', ".")
        } else {
            cleaned.replace(',', "")
        }
    } else if cleaned.contains(',') {
        let comma_count = cleaned.chars().filter(|&c| c == ',').count();
        if comma_count == 1 {
            cleaned.replace(',', ".")
        } else {
            cleaned.replace(',', "")
        }
    } else {
        cleaned
    };

    match normalized.parse::<f64>() {
        Ok(val) if val.is_finite() => val,
        _ => fallback,
    }
}
