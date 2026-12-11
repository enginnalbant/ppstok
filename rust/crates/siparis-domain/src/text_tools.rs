//! Turkish locale-aware text transformations, document stats, and Cari abbreviation generator.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TextStats {
    pub char_count: u32,
    pub word_count: u32,
    pub line_count: u32,
}

pub const MODE_UPPERCASE: u32 = 0;
pub const MODE_LOWERCASE: u32 = 1;
pub const MODE_TITLECASE: u32 = 2;
pub const MODE_TRIM_LINES: u32 = 3;
pub const MODE_SORT_LINES: u32 = 4;
pub const MODE_REVERSE: u32 = 5;
pub const MODE_SLUGIFY: u32 = 6;

pub fn to_turkish_upper(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            'i' => out.push('İ'),
            'ı' => out.push('I'),
            'ğ' => out.push('Ğ'),
            'ü' => out.push('Ü'),
            'ş' => out.push('Ş'),
            'ö' => out.push('Ö'),
            'ç' => out.push('Ç'),
            c => {
                for uc in c.to_uppercase() {
                    out.push(uc);
                }
            }
        }
    }
    out
}

pub fn to_turkish_lower(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            'I' => out.push('ı'),
            'İ' => out.push('i'),
            'Ğ' => out.push('ğ'),
            'Ü' => out.push('ü'),
            'Ş' => out.push('ş'),
            'Ö' => out.push('ö'),
            'Ç' => out.push('ç'),
            c => {
                for lc in c.to_lowercase() {
                    out.push(lc);
                }
            }
        }
    }
    out
}

pub fn slugify_turkish(input: &str) -> String {
    let lower = to_turkish_lower(input);
    let mut raw = String::with_capacity(lower.len());
    for ch in lower.chars() {
        match ch {
            'ğ' => raw.push('g'),
            'ü' => raw.push('u'),
            'ş' => raw.push('s'),
            'ı' => raw.push('i'),
            'ö' => raw.push('o'),
            'ç' => raw.push('c'),
            c if c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' => raw.push(c),
            c if c.is_whitespace() => raw.push('-'),
            _ => {}
        }
    }
    let mut collapsed = String::with_capacity(raw.len());
    let mut prev_dash = false;
    for ch in raw.chars() {
        if ch == '-' {
            if !prev_dash {
                collapsed.push('-');
                prev_dash = true;
            }
        } else {
            collapsed.push(ch);
            prev_dash = false;
        }
    }
    collapsed
}

pub fn transform_turkish_text(input: &str, mode: u32) -> String {
    if input.is_empty() {
        return String::new();
    }
    match mode {
        MODE_UPPERCASE => to_turkish_upper(input),
        MODE_LOWERCASE => to_turkish_lower(input),
        MODE_TITLECASE => input
            .split(' ')
            .map(|word| {
                let mut chars = word.chars();
                match chars.next() {
                    None => String::new(),
                    Some(first) => {
                        let mut s = to_turkish_upper(&first.to_string());
                        s.push_str(&to_turkish_lower(chars.as_str()));
                        s
                    }
                }
            })
            .collect::<Vec<_>>()
            .join(" "),
        MODE_TRIM_LINES => input
            .split('\n')
            .map(str::trim)
            .filter(|line| !line.is_empty())
            .collect::<Vec<_>>()
            .join("\n"),
        MODE_SORT_LINES => {
            let mut lines: Vec<&str> = input.split('\n').collect();
            lines.sort_by_key(|l| to_turkish_lower(l));
            lines.join("\n")
        }
        MODE_REVERSE => input.chars().rev().collect(),
        MODE_SLUGIFY => slugify_turkish(input),
        _ => String::new(),
    }
}

pub fn compute_text_stats(input: &str) -> TextStats {
    if input.is_empty() {
        return TextStats {
            char_count: 0,
            word_count: 0,
            line_count: 0,
        };
    }
    let char_count = input.encode_utf16().count() as u32;
    let word_count = input.split_whitespace().count() as u32;
    let line_count = (input.bytes().filter(|&b| b == b'\n').count() + 1) as u32;
    TextStats {
        char_count,
        word_count,
        line_count,
    }
}

pub fn cari_abbreviation(name: &str) -> String {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return "CR".to_string();
    }
    let mut ascii = String::new();
    for ch in to_turkish_upper(trimmed).chars() {
        let mapped = match ch {
            'Ç' => 'C',
            'Ğ' => 'G',
            'İ' => 'I',
            'Ö' => 'O',
            'Ş' => 'S',
            'Ü' => 'U',
            c if c.is_ascii_alphanumeric() => c,
            _ => continue,
        };
        ascii.push(mapped);
        if ascii.len() == 4 {
            break;
        }
    }
    if ascii.is_empty() {
        "CR".to_string()
    } else {
        ascii
    }
}
