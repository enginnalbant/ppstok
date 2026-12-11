//! Native Rust Architecture & File-Size Enforcement Gate (`siparis-cli arch-check`).

use crate::arch_graph::{build_import_graph, detect_boundary_violations, detect_cycles};
use std::fs;
use std::path::Path;

pub struct SizeRule {
    pub label: &'static str,
    pub max: usize,
}

pub fn classify_file(rel: &str) -> SizeRule {
    if rel.ends_with(".spec.ts")
        || rel.ends_with("/tests.rs")
        || rel.ends_with("/tests_core.rs")
        || rel.ends_with("/tests_extended.rs")
    {
        return SizeRule {
            label: "Test",
            max: 250,
        };
    }
    if rel.ends_with(".rs") {
        return SizeRule {
            label: "Rust Module",
            max: 200,
        };
    }
    if rel.contains("/database/") {
        return SizeRule {
            label: "Database Module",
            max: 200,
        };
    }
    if rel.contains("/models/") {
        return SizeRule {
            label: "Model",
            max: 150,
        };
    }
    if rel.ends_with(".service.ts") {
        return SizeRule {
            label: "Service",
            max: 200,
        };
    }
    if rel.contains("/domain/") {
        return SizeRule {
            label: "Business Logic",
            max: 200,
        };
    }
    if rel.ends_with(".utils.ts") || rel.contains("/wasm/") {
        return SizeRule {
            label: "Utility",
            max: 150,
        };
    }
    SizeRule {
        label: "UI Component",
        max: 150,
    }
}

pub fn count_effective_lines(content: &str) -> usize {
    content
        .lines()
        .map(str::trim)
        .filter(|l| {
            !l.is_empty()
                && !l.starts_with("//")
                && !l.starts_with("/*")
                && !l.starts_with('*')
                && !l.starts_with("<!--")
        })
        .count()
}

fn walk_modular(root: &Path, dir: &Path, out: &mut Vec<String>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        if matches!(
            name_str.as_ref(),
            "node_modules" | "dist" | "target" | ".angular"
        ) {
            continue;
        }
        if path.is_dir() {
            walk_modular(root, &path, out);
        } else if matches!(
            path.extension().and_then(|e| e.to_str()),
            Some("ts" | "html" | "css" | "rs")
        ) {
            if let Ok(rel) = path.strip_prefix(root) {
                out.push(rel.to_string_lossy().replace('\\', "/"));
            }
        }
    }
}

pub fn run(root: &Path) -> bool {
    let mut files = Vec::new();
    for sub in ["src", "rust"] {
        let p = root.join(sub);
        if p.is_dir() {
            walk_modular(root, &p, &mut files);
        }
    }
    files.sort();

    let mut violations = Vec::new();
    let mut total_lines = 0usize;
    for rel in &files {
        let content = fs::read_to_string(root.join(rel)).unwrap_or_default();
        let lines = count_effective_lines(&content);
        let rule = classify_file(rel);
        total_lines += lines;
        if lines > rule.max {
            violations.push((rel.clone(), rule.label, lines, rule.max));
        }
    }

    let ts_files: Vec<String> = files
        .iter()
        .filter(|f| f.ends_with(".ts"))
        .cloned()
        .collect();
    let graph = build_import_graph(root, &ts_files);
    let cycles = detect_cycles(&graph);
    let boundaries = detect_boundary_violations(&graph);

    let avg = if files.is_empty() {
        0
    } else {
        ((total_lines as f64) / (files.len() as f64)).round() as usize
    };
    println!("=== ARCHITECTURE & FILE-SIZE AUDIT (Rust CLI) ===");
    println!("Modular files checked : {}", files.len());
    println!("Average modular size  : {} effective lines", avg);
    println!("Modular violations    : {}", violations.len());
    println!("Circular dependencies : {}", cycles.len());
    println!("Boundary violations   : {}", boundaries.len());

    if !violations.is_empty() {
        eprintln!("\nFAILED: Modular files exceeding absolute limits:");
        for (rel, label, lines, max) in &violations {
            eprintln!("  - {} ({}): {} lines > max {}", rel, label, lines, max);
        }
    }
    if !cycles.is_empty() {
        eprintln!("\nFAILED: Circular dependencies detected:");
        for cyc in &cycles {
            eprintln!("  - {}", cyc.join(" -> "));
        }
    }
    if !boundaries.is_empty() {
        eprintln!("\nFAILED: Architectural layer boundary violations detected:");
        for (from, to, rule) in &boundaries {
            eprintln!("  - {} -> {} ({})", from, to, rule);
        }
    }

    if violations.is_empty() && cycles.is_empty() && boundaries.is_empty() {
        println!("\nPASS: All modular TS & Rust files comply with size limits, layer boundaries, and have 0 circular dependencies.");
        true
    } else {
        false
    }
}
