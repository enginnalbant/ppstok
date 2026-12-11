//! Repository language LOC and Rust adoption audit (`siparis-cli audit`).

use crate::arch_check::count_effective_lines;
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

const SKIP_DIRS: &[&str] = &[
    "node_modules",
    "dist",
    ".angular",
    ".git",
    "target",
    "docs",
    ".playwright-cli",
];

fn walk_source(dir: &Path, stats: &mut BTreeMap<&'static str, (usize, usize)>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name();
        if path.is_dir() {
            if !SKIP_DIRS.contains(&name.to_string_lossy().as_ref()) {
                walk_source(&path, stats);
            }
            continue;
        }
        let lang = match path.extension().and_then(|e| e.to_str()) {
            Some("rs") => "Rust",
            Some("ts") => "TypeScript",
            Some("mjs" | "js") => "JavaScript",
            Some("html") => "HTML",
            Some("css") => "CSS",
            _ => continue,
        };
        let lines = fs::read_to_string(&path)
            .map(|c| count_effective_lines(&c))
            .unwrap_or(0);
        let rec = stats.entry(lang).or_insert((0, 0));
        rec.0 += 1;
        rec.1 += lines;
    }
}

pub fn run(root: &Path) -> bool {
    let mut stats: BTreeMap<&'static str, (usize, usize)> = BTreeMap::new();
    for sub in ["src", "rust", "scripts"] {
        let p = root.join(sub);
        if p.is_dir() {
            walk_source(&p, &mut stats);
        }
    }
    let total_lines: usize = stats.values().map(|(_, l)| *l).sum();
    let rust_lines = stats.get("Rust").map_or(0, |(_, l)| *l);
    let rust_pct = if total_lines > 0 {
        (rust_lines as f64 / total_lines as f64) * 100.0
    } else {
        0.0
    };

    println!("=== REPOSITORY RUST ADOPTION AUDIT (siparis-cli) ===");
    let mut rows: Vec<(&&str, &(usize, usize))> = stats.iter().collect();
    rows.sort_by_key(|a| std::cmp::Reverse(a.1 .1));
    for (lang, (files, lines)) in rows {
        let pct = if total_lines > 0 {
            (*lines as f64 / total_lines as f64) * 100.0
        } else {
            0.0
        };
        println!(
            "  {:<12} : {:>4} files | {:>6} effective LOC ({:.1}%)",
            lang, files, lines, pct
        );
    }
    println!(
        "  Total Source : {} effective LOC | Rust Share: {:.1}%",
        total_lines, rust_pct
    );
    true
}
