//! Default taxonomy tree for Product Intelligence Engine.

use crate::models::{CategoryLifecycleState, CategoryNode};

pub fn default_taxonomy() -> Vec<CategoryNode> {
    vec![
        cat(
            "cat-fasteners-screws-pan",
            "Pan Head Screws",
            Some("cat-fasteners-screws"),
            &["Fasteners", "Screws", "Pan Head Screws"],
            "Fasteners",
            &["Screw"],
            "Bombe basli / pan head metric screws",
        ),
        cat(
            "cat-fasteners-screws-csk",
            "Countersunk Screws",
            Some("cat-fasteners-screws"),
            &["Fasteners", "Screws", "Countersunk Screws"],
            "Fasteners",
            &["Screw"],
            "Havsa basli / countersunk screws",
        ),
        cat(
            "cat-fasteners-screws-soc",
            "Socket Head Screws",
            Some("cat-fasteners-screws"),
            &["Fasteners", "Screws", "Socket Head Screws"],
            "Fasteners",
            &["Screw"],
            "Silindir / imbus basli screws",
        ),
        cat(
            "cat-fasteners-nuts",
            "Nuts",
            Some("cat-fasteners"),
            &["Fasteners", "Nuts"],
            "Fasteners",
            &["Nut"],
            "Hex, flange, and lock nuts (DIN 934, ISO 4032)",
        ),
        cat(
            "cat-fasteners-washers",
            "Washers",
            Some("cat-fasteners"),
            &["Fasteners", "Washers"],
            "Fasteners",
            &["Washer"],
            "Flat and spring washers (DIN 125, DIN 127)",
        ),
        cat(
            "cat-pilates-cadillac",
            "Cadillac Systems",
            Some("cat-pilates"),
            &["Pilates Equipment", "Cadillac Systems"],
            "Pilates Equipment",
            &["Cadillac Reformer"],
            "Combo and wooden Cadillac reformer equipment",
        ),
        cat(
            "cat-pilates-reformer",
            "Reformer Systems",
            Some("cat-pilates"),
            &["Pilates Equipment", "Reformer Systems"],
            "Pilates Equipment",
            &["Reformer Machine"],
            "Standard studio and home reformer systems",
        ),
        cat(
            "cat-pilates-acc",
            "Reformer Accessories",
            Some("cat-pilates"),
            &["Pilates Equipment", "Reformer Accessories"],
            "Pilates Equipment",
            &["Accessory Spring"],
            "Springs, straps, boxes, and reformer spare parts",
        ),
        cat(
            "cat-pt-bearings",
            "Bearings",
            Some("cat-pt"),
            &["Power Transmission", "Bearings"],
            "Power Transmission",
            &["Bearing"],
            "Deep groove and roller industrial bearings",
        ),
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
        parent_id: parent_id.map(ToString::to_string),
        path: path.iter().map(|s| (*s).to_string()).collect(),
        description: desc.to_string(),
        lifecycle_state: CategoryLifecycleState::Active,
        expected_identities: identities.iter().map(|s| (*s).to_string()).collect(),
        expected_family: family.to_string(),
        version: 1,
    }
}
