//! Currency conversion and strict Turkish/English localized numeric parsing.

pub const USD_TO_TRY: f64 = 34.0;
pub const EUR_TO_TRY: f64 = 37.0;

pub const LOCALE_AUTO: u8 = 0;
pub const LOCALE_TR: u8 = 1;
pub const LOCALE_EN: u8 = 2;

pub fn convert_to_try(amount: f64, currency_code: u32) -> f64 {
    if !amount.is_finite() {
        return 0.0;
    }
    match currency_code {
        0 => amount,
        1 => amount * USD_TO_TRY,
        2 => amount * EUR_TO_TRY,
        _ => f64::NAN,
    }
}

fn is_valid_thousands_grouping(parts: &[&str]) -> bool {
    if parts.len() < 2 {
        return false;
    }
    let head = parts[0];
    if head.is_empty() || head.len() > 3 || head == "0" || (head.len() > 1 && head.starts_with('0'))
    {
        return false;
    }
    parts[1..].iter().all(|p| p.len() == 3)
}

fn parse_normalized(sign: &str, body: &str, fallback: f64) -> f64 {
    let mut buf = String::with_capacity(sign.len() + body.len());
    buf.push_str(sign);
    buf.push_str(body);
    match buf.parse::<f64>() {
        Ok(val) if val.is_finite() => val,
        _ => fallback,
    }
}

pub fn parse_localized_number(raw: &str, locale_mode: u8, fallback: f64) -> f64 {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return fallback;
    }

    let (sign, body) = if let Some(rest) = trimmed.strip_prefix('-') {
        ("-", rest)
    } else if let Some(rest) = trimmed.strip_prefix('+') {
        ("+", rest)
    } else {
        ("", trimmed)
    };

    if body.is_empty()
        || !body
            .bytes()
            .all(|b| b.is_ascii_digit() || b == b'.' || b == b',')
    {
        return fallback;
    }

    let has_comma = body.contains(',');
    let has_dot = body.contains('.');

    if has_comma && has_dot {
        let last_comma = body.rfind(',').unwrap_or(0);
        let last_dot = body.rfind('.').unwrap_or(0);
        if last_comma > last_dot {
            if body.find(',') != Some(last_comma) {
                return fallback;
            }
            let int_str = &body[..last_comma];
            let frac_str = &body[last_comma + 1..];
            let int_parts: Vec<&str> = int_str.split('.').collect();
            if frac_str.is_empty() || !is_valid_thousands_grouping(&int_parts) {
                return fallback;
            }
            let normalized = format!("{}.{}", int_str.replace('.', ""), frac_str);
            return parse_normalized(sign, &normalized, fallback);
        }
        if body.find('.') != Some(last_dot) {
            return fallback;
        }
        let int_str = &body[..last_dot];
        let frac_str = &body[last_dot + 1..];
        let int_parts: Vec<&str> = int_str.split(',').collect();
        if frac_str.is_empty() || !is_valid_thousands_grouping(&int_parts) {
            return fallback;
        }
        let normalized = format!("{}.{}", int_str.replace(',', ""), frac_str);
        return parse_normalized(sign, &normalized, fallback);
    }

    if has_comma || has_dot {
        let sep = if has_comma { ',' } else { '.' };
        let parts: Vec<&str> = body.split(sep).collect();
        if parts.len() > 2 {
            if (locale_mode == LOCALE_TR && sep == ',') || (locale_mode == LOCALE_EN && sep == '.')
            {
                return fallback;
            }
            if !is_valid_thousands_grouping(&parts) {
                return fallback;
            }
            return parse_normalized(sign, &parts.join(""), fallback);
        }

        let (int_part, frac_part) = (parts[0], parts[1]);
        if int_part.is_empty() || frac_part.is_empty() {
            return fallback;
        }
        let ambiguous_grouping = int_part.len() <= 3
            && int_part != "0"
            && !(int_part.len() > 1 && int_part.starts_with('0'))
            && frac_part.len() == 3;
        if ambiguous_grouping {
            if locale_mode == LOCALE_AUTO {
                return fallback;
            }
            let is_thousands = (locale_mode == LOCALE_TR && sep == '.')
                || (locale_mode == LOCALE_EN && sep == ',');
            let normalized = if is_thousands {
                format!("{}{}", int_part, frac_part)
            } else {
                format!("{}.{}", int_part, frac_part)
            };
            return parse_normalized(sign, &normalized, fallback);
        }
        if locale_mode == LOCALE_EN && sep == ',' {
            return fallback;
        }
        let normalized = format!("{}.{}", int_part, frac_part);
        return parse_normalized(sign, &normalized, fallback);
    }

    parse_normalized(sign, body, fallback)
}

pub fn parse_safe_number(raw: &str, fallback: f64) -> f64 {
    parse_localized_number(raw, LOCALE_AUTO, fallback)
}
