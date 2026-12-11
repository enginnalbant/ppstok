//! Multilingual Turkish/English technical terminology, compound expressions, and default taxonomy.

use crate::models::{CategoryLifecycleState, CategoryNode};

pub struct TermEntry {
    pub alias: &'static str,
    pub canonical: &'static str,
    pub semantic_type: &'static str,
    pub family: &'static str,
}

pub const COMPOUND_TERMS: &[TermEntry] = &[
    TermEntry { alias: "bombe basli", canonical: "Pan Head Screw", semantic_type: "SUBTYPE", family: "Fasteners" },
    TermEntry { alias: "pan head", canonical: "Pan Head Screw", semantic_type: "SUBTYPE", family: "Fasteners" },
    TermEntry { alias: "havsa basli", canonical: "Countersunk Screw", semantic_type: "SUBTYPE", family: "Fasteners" },
    TermEntry { alias: "countersunk", canonical: "Countersunk Screw", semantic_type: "SUBTYPE", family: "Fasteners" },
    TermEntry { alias: "silindir basli", canonical: "Socket Head Screw", semantic_type: "SUBTYPE", family: "Fasteners" },
    TermEntry { alias: "imbus", canonical: "Socket Head Screw", semantic_type: "SUBTYPE", family: "Fasteners" },
    TermEntry { alias: "alti kose", canonical: "Hex Nut", semantic_type: "SUBTYPE", family: "Fasteners" },
    TermEntry { alias: "hex nut", canonical: "Hex Nut", semantic_type: "SUBTYPE", family: "Fasteners" },
    TermEntry { alias: "duz pul", canonical: "Flat Washer", semantic_type: "SUBTYPE", family: "Fasteners" },
    TermEntry { alias: "flat washer", canonical: "Flat Washer", semantic_type: "SUBTYPE", family: "Fasteners" },
    TermEntry { alias: "yay seti", canonical: "Reformer Spring Set", semantic_type: "SUBTYPE", family: "Pilates Equipment" },
    TermEntry { alias: "spring set", canonical: "Reformer Spring Set", semantic_type: "SUBTYPE", family: "Pilates Equipment" },
    TermEntry { alias: "cadillac reformer", canonical: "Cadillac Systems", semantic_type: "SUBTYPE", family: "Pilates Equipment" },
    TermEntry { alias: "combo cadillac", canonical: "Cadillac Systems", semantic_type: "SUBTYPE", family: "Pilates Equipment" },
    TermEntry { alias: "paslanmaz celik", canonical: "Stainless Steel", semantic_type: "MATERIAL", family: "General" },
    TermEntry { alias: "stainless steel", canonical: "Stainless Steel", semantic_type: "MATERIAL", family: "General" },
    TermEntry { alias: "galvaniz", canonical: "Galvanized Steel", semantic_type: "SURFACE", family: "General" },
    TermEntry { alias: "ahsap", canonical: "Wood", semantic_type: "MATERIAL", family: "General" },
    TermEntry { alias: "aluminyum", canonical: "Aluminum", semantic_type: "MATERIAL", family: "General" },
];

pub const IDENTITY_TERMS: &[TermEntry] = &[
    TermEntry { alias: "vida", canonical: "Screw", semantic_type: "IDENTITY", family: "Fasteners" },
    TermEntry { alias: "civata", canonical: "Bolt", semantic_type: "IDENTITY", family: "Fasteners" },
    TermEntry { alias: "screw", canonical: "Screw", semantic_type: "IDENTITY", family: "Fasteners" },
    TermEntry { alias: "bolt", canonical: "Bolt", semantic_type: "IDENTITY", family: "Fasteners" },
    TermEntry { alias: "somun", canonical: "Nut", semantic_type: "IDENTITY", family: "Fasteners" },
    TermEntry { alias: "nut", canonical: "Nut", semantic_type: "IDENTITY", family: "Fasteners" },
    TermEntry { alias: "pul", canonical: "Washer", semantic_type: "IDENTITY", family: "Fasteners" },
    TermEntry { alias: "rondela", canonical: "Washer", semantic_type: "IDENTITY", family: "Fasteners" },
    TermEntry { alias: "washer", canonical: "Washer", semantic_type: "IDENTITY", family: "Fasteners" },
    TermEntry { alias: "yay", canonical: "Accessory Spring", semantic_type: "IDENTITY", family: "Pilates Equipment" },
    TermEntry { alias: "spring", canonical: "Accessory Spring", semantic_type: "IDENTITY", family: "Pilates Equipment" },
    TermEntry { alias: "cadillac", canonical: "Cadillac Reformer", semantic_type: "IDENTITY", family: "Pilates Equipment" },
    TermEntry { alias: "reformer", canonical: "Reformer Machine", semantic_type: "IDENTITY", family: "Pilates Equipment" },
    TermEntry { alias: "rulman", canonical: "Bearing", semantic_type: "IDENTITY", family: "Power Transmission" },
    TermEntry { alias: "bearing", canonical: "Bearing", semantic_type: "IDENTITY", family: "Power Transmission" },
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

pub fn default_taxonomy() -> Vec<CategoryNode> {
    vec![
        cat("cat-fasteners-screws-pan", "Pan Head Screws", Some("cat-fasteners-screws"), &["Fasteners", "Screws", "Pan Head Screws"], "Fasteners", &["Screw"], "Bombe basli / pan head metric screws"),
        cat("cat-fasteners-screws-csk", "Countersunk Screws", Some("cat-fasteners-screws"), &["Fasteners", "Screws", "Countersunk Screws"], "Fasteners", &["Screw"], "Havsa basli / countersunk screws"),
        cat("cat-fasteners-screws-soc", "Socket Head Screws", Some("cat-fasteners-screws"), &["Fasteners", "Screws", "Socket Head Screws"], "Fasteners", &["Screw"], "Silindir / imbus basli screws"),
        cat("cat-fasteners-nuts", "Nuts", Some("cat-fasteners"), &["Fasteners", "Nuts"], "Fasteners", &["Nut"], "Hex, flange, and lock nuts (DIN 934, ISO 4032)"),
        cat("cat-fasteners-washers", "Washers", Some("cat-fasteners"), &["Fasteners", "Washers"], "Fasteners", &["Washer"], "Flat and spring washers (DIN 125, DIN 127)"),
        cat("cat-pilates-cadillac", "Cadillac Systems", Some("cat-pilates"), &["Pilates Equipment", "Cadillac Systems"], "Pilates Equipment", &["Cadillac Reformer"], "Combo and wooden Cadillac reformer equipment"),
        cat("cat-pilates-reformer", "Reformer Systems", Some("cat-pilates"), &["Pilates Equipment", "Reformer Systems"], "Pilates Equipment", &["Reformer Machine"], "Standard studio and home reformer systems"),
        cat("cat-pilates-acc", "Reformer Accessories", Some("cat-pilates"), &["Pilates Equipment", "Reformer Accessories"], "Pilates Equipment", &["Accessory Spring"], "Springs, straps, boxes, and reformer spare parts"),
        cat("cat-pt-bearings", "Bearings", Some("cat-pt"), &["Power Transmission", "Bearings"], "Power Transmission", &["Bearing"], "Deep groove and roller industrial bearings"),
    ]
}

fn cat(
    id: &str,
    name: &str,
    parent_id: Option<&str>,
    path: &[&str],
    family: &str,
    identities: &[&str],
    desc: &str,
) -> CategoryNode {
    CategoryNode {
        id: id.to_string(),
        name: name.to_string(),
        parent_id: parent_id.map(|s| s.to_string()),
        path: path.iter().map(|s| s.to_string()).collect(),
        description: desc.to_string(),
        lifecycle_state: CategoryLifecycleState::Active,
        expected_identities: identities.iter().map(|s| s.to_string()).collect(),
        expected_family: family.to_string(),
        version: 1,
    }
}
