//! Multilingual Turkish/English technical terminology & text normalization.

pub use crate::taxonomy_defaults::default_taxonomy;

pub struct TermEntry {
    pub alias: &'static str,
    pub canonical: &'static str,
    pub semantic_type: &'static str,
    pub family: &'static str,
}

const fn term(
    alias: &'static str,
    canonical: &'static str,
    semantic_type: &'static str,
    family: &'static str,
) -> TermEntry {
    TermEntry {
        alias,
        canonical,
        semantic_type,
        family,
    }
}

pub const COMPOUND_TERMS: &[TermEntry] = &[
    term("bombe basli", "Pan Head Screw", "SUBTYPE", "Fasteners"),
    term("pan head", "Pan Head Screw", "SUBTYPE", "Fasteners"),
    term("havsa basli", "Countersunk Screw", "SUBTYPE", "Fasteners"),
    term("countersunk", "Countersunk Screw", "SUBTYPE", "Fasteners"),
    term(
        "silindir basli",
        "Socket Head Screw",
        "SUBTYPE",
        "Fasteners",
    ),
    term("imbus", "Socket Head Screw", "SUBTYPE", "Fasteners"),
    term("alti kose", "Hex Nut", "SUBTYPE", "Fasteners"),
    term("hex nut", "Hex Nut", "SUBTYPE", "Fasteners"),
    term("duz pul", "Flat Washer", "SUBTYPE", "Fasteners"),
    term("flat washer", "Flat Washer", "SUBTYPE", "Fasteners"),
    term(
        "yay seti",
        "Reformer Spring Set",
        "SUBTYPE",
        "Pilates Equipment",
    ),
    term(
        "spring set",
        "Reformer Spring Set",
        "SUBTYPE",
        "Pilates Equipment",
    ),
    term(
        "cadillac reformer",
        "Cadillac Systems",
        "SUBTYPE",
        "Pilates Equipment",
    ),
    term(
        "combo cadillac",
        "Cadillac Systems",
        "SUBTYPE",
        "Pilates Equipment",
    ),
    term("paslanmaz celik", "Stainless Steel", "MATERIAL", "General"),
    term("stainless steel", "Stainless Steel", "MATERIAL", "General"),
    term("galvaniz", "Galvanized Steel", "SURFACE", "General"),
    term("ahsap", "Wood", "MATERIAL", "General"),
    term("aluminyum", "Aluminum", "MATERIAL", "General"),
];

pub const IDENTITY_TERMS: &[TermEntry] = &[
    term("vida", "Screw", "IDENTITY", "Fasteners"),
    term("civata", "Bolt", "IDENTITY", "Fasteners"),
    term("screw", "Screw", "IDENTITY", "Fasteners"),
    term("bolt", "Bolt", "IDENTITY", "Fasteners"),
    term("somun", "Nut", "IDENTITY", "Fasteners"),
    term("nut", "Nut", "IDENTITY", "Fasteners"),
    term("pul", "Washer", "IDENTITY", "Fasteners"),
    term("rondela", "Washer", "IDENTITY", "Fasteners"),
    term("washer", "Washer", "IDENTITY", "Fasteners"),
    term("yay", "Accessory Spring", "IDENTITY", "Pilates Equipment"),
    term(
        "spring",
        "Accessory Spring",
        "IDENTITY",
        "Pilates Equipment",
    ),
    term(
        "cadillac",
        "Cadillac Reformer",
        "IDENTITY",
        "Pilates Equipment",
    ),
    term(
        "reformer",
        "Reformer Machine",
        "IDENTITY",
        "Pilates Equipment",
    ),
    term("rulman", "Bearing", "IDENTITY", "Power Transmission"),
    term("bearing", "Bearing", "IDENTITY", "Power Transmission"),
];

pub fn normalize_text(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        let mapped = match ch {
            'Ç' | 'ç' => 'c',
            'Ğ' | 'ğ' => 'g',
            'İ' | 'I' | 'ı' | 'i' => 'i',
            'Ö' | 'ö' => 'o',
            'Ş' | 'ş' => 's',
            'Ü' | 'ü' => 'u',
            _ if ch.is_ascii_alphanumeric() => ch.to_ascii_lowercase(),
            'x' | 'X' | '×' => 'x',
            _ => ' ',
        };
        out.push(mapped);
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}
