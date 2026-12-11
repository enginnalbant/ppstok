//! Turkish-aware character folding, search scoring, whitespace normalization, and mojibake repair.

pub fn fold_turkish(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            'Ç' | 'ç' => out.push('c'),
            'Ğ' | 'ğ' => out.push('g'),
            'İ' | 'I' | 'ı' | 'i' => out.push('i'),
            'Ö' | 'ö' => out.push('o'),
            'Ş' | 'ş' => out.push('s'),
            'Ü' | 'ü' => out.push('u'),
            c => {
                for lc in c.to_lowercase() {
                    out.push(lc);
                }
            }
        }
    }
    out
}

pub fn normalize_turkish_string(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut prev_space = false;
    for ch in input.trim().chars() {
        if ch.is_whitespace() {
            if !prev_space {
                out.push(' ');
                prev_space = true;
            }
        } else {
            prev_space = false;
            match ch {
                'I' => out.push('ı'),
                'İ' => out.push('i'),
                c => {
                    for lc in c.to_lowercase() {
                        out.push(lc);
                    }
                }
            }
        }
    }
    out
}

pub fn score_match(haystack: &str, query: &str) -> u32 {
    let q = fold_turkish(query.trim());
    if q.is_empty() {
        return 100;
    }
    let h = fold_turkish(haystack);
    if h == q {
        100
    } else if h.starts_with(&q) {
        90
    } else if h.contains(&q) {
        75
    } else {
        let mut tokens = q.split_whitespace();
        if let Some(first) = tokens.next() {
            if h.contains(first) && tokens.all(|tok| h.contains(tok)) {
                return 60;
            }
        }
        0
    }
}

const MOJIBAKE_PAIRS: &[(&str, &str)] = &[
    ("K\u{FFFD}\u{FFFD}", "KİŞİ"),
    ("KI\u{FFFD}", "KİŞİ"),
    ("K\u{FFFD}I", "KİŞİ"),
    ("KII", "KİŞİ"),
    ("k\u{FFFD}\u{FFFD}", "kişi"),
    ("ki\u{FFFD}", "kişi"),
    ("k\u{FFFD}i", "kişi"),
    ("kii", "kişi"),
    ("OLU\u{FFFD}TURULMA", "OLUŞTURULMA"),
    ("OLUTURULMA", "OLUŞTURULMA"),
    ("olu\u{FFFD}Turulma", "oluşturulma"),
    ("oluturulma", "oluşturulma"),
    ("SIPARI\u{FFFD}", "SİPARİŞ"),
    ("SIPARI", "SİPARİŞ"),
    ("sipari\u{FFFD}i", "sipariş"),
    ("M\u{FFFD}\u{FFFD}TERI", "MÜŞTERİ"),
    ("M\u{FFFD}TERI", "MÜŞTERİ"),
    ("MTERI", "MÜŞTERİ"),
    ("m\u{FFFD}\u{FFFD}teri", "müşteri"),
    ("m\u{FFFD}teri", "müşteri"),
    ("mteri", "müşteri"),
    ("\u{FFFD}DEME", "ÖDEME"),
    ("\u{FFFD}deme", "ödeme"),
    ("Y\u{FFFD}NETICI", "YÖNETİCİ"),
    ("YNETICI", "YÖNETİCİ"),
    ("y\u{FFFD}netici", "yönetici"),
    ("ynetici", "yönetici"),
    ("Onayland\u{FFFD}", "Onaylandı"),
    ("onayland\u{FFFD}", "onaylandı"),
    ("Haz\u{FFFD}rlan\u{FFFD}yor", "Hazırlanıyor"),
    ("Hazrlanyor", "Hazırlanıyor"),
    ("haz\u{FFFD}rlan\u{FFFD}yor", "hazırlanıyor"),
    ("hazrlanyor", "hazırlanıyor"),
    ("\u{FFFD}dend\u{FFFD}", "Ödendi"),
    ("\u{FFFD}dendi", "Ödendi"),
    ("Onay A\u{FFFD}amas\u{FFFD}nda", "Onay Aşamasında"),
    ("Onay A\u{FFFD}am\u{FFFD}nda", "Onay Aşamasında"),
    ("Onay Aamasnda", "Onay Aşamasında"),
    ("Sevk Edild\u{FFFD}", "Sevk Edildi"),
    ("sevk edild\u{FFFD}", "sevk edildi"),
    ("Teslim Edild\u{FFFD}", "Teslim Edildi"),
    ("teslim edild\u{FFFD}", "teslim edildi"),
];

pub fn clean_turkish_mojibake(input: &str) -> String {
    if input.is_empty() {
        return String::new();
    }
    let mut cleaned = input.to_string();
    for &(from, to) in MOJIBAKE_PAIRS {
        if cleaned.contains(from) {
            cleaned = cleaned.replace(from, to);
        }
    }
    cleaned
}
