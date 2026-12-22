//! Native Rust SHA-256 index freshness validator (`siparis-cli index-check`).

use crate::json_mini;
use crate::sha256::short_sha256;
use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

const EXCLUDED_DIRS: &[&str] = &[
    "node_modules",
    "dist",
    ".angular",
    ".git",
    "target",
    "build",
    "coverage",
    ".venv",
    "venv",
    "__pycache__",
    ".playwright-cli",
];

const EXCLUDED_FILES: &[&str] = &[
    "package-lock.json",
    "Cargo.lock",
    ".DS_Store",
    ".git",
    "repo-tree-index.json",
];

const SUPPORTED_EXTS: &[&str] = &[
    "ts",
    "tsx",
    "js",
    "mjs",
    "cjs",
    "rs",
    "py",
    "sql",
    "html",
    "css",
    "scss",
    "json",
    "toml",
    "yml",
    "yaml",
    "md",
    "mdc",
    "rules",
    "sh",
    "webmanifest",
];

const REQUIRED_INDEXES: &[&str] = &[
    "files.json",
    "symbols.json",
    "dependencies.json",
    "modules.json",
    "apis.json",
    "database.json",
    "tests.json",
    "graph.json",
    "tree-index.json",
    "tree-graph.json",
    "ai-assistant-context.json",
];

fn is_sensitive(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower == ".env"
        || lower.starts_with(".env.")
        || lower.ends_with(".pem")
        || lower.ends_with(".key")
        || lower.ends_with(".p12")
        || lower == "firebase-applet-config.json"
        || (lower.contains("credentials") && lower.ends_with(".json"))
}

fn is_indexable_file(path: &Path, name: &str) -> bool {
    if name == "Dockerfile" || name.ends_with(".Dockerfile") {
        return true;
    }
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        let ext_lower = ext.to_ascii_lowercase();
        return SUPPORTED_EXTS.contains(&ext_lower.as_str());
    }
    false
}

fn walk_indexable(root: &Path, dir: &Path, out: &mut Vec<String>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(rel_path) = path.strip_prefix(root) else {
            continue;
        };
        let rel = rel_path.to_string_lossy().replace('\\', "/");
        if rel == "docs/codebase" || rel.starts_with("docs/codebase/") {
            continue;
        }
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        if path.is_dir() {
            if !EXCLUDED_DIRS.contains(&name_str.as_ref()) {
                walk_indexable(root, &path, out);
            }
            continue;
        }
        if EXCLUDED_FILES.contains(&name_str.as_ref()) || is_sensitive(&name_str) {
            continue;
        }
        if is_indexable_file(&path, &name_str) {
            out.push(rel);
        }
    }
}

pub fn run(root: &Path) -> bool {
    let index_dir = root.join("docs/codebase/indexes");
    let cache_path = index_dir.join(".cache.json");

    let missing_artifacts: Vec<&&str> = REQUIRED_INDEXES
        .iter()
        .filter(|name| !index_dir.join(name).exists())
        .collect();

    let cache_entries = fs::read_to_string(&cache_path)
        .ok()
        .and_then(|raw| json_mini::parse(&raw).ok())
        .and_then(|v| v.get("entries").and_then(|e| e.as_object()).cloned())
        .unwrap_or_default();

    let mut current_files = Vec::new();
    walk_indexable(root, root, &mut current_files);
    current_files.sort();
    let current_set: BTreeSet<&str> = current_files.iter().map(String::as_str).collect();

    let mut stale = Vec::new();
    for rel in &current_files {
        let bytes = fs::read(root.join(rel)).unwrap_or_default();
        let hash = short_sha256(&bytes);
        let cached_hash = cache_entries
            .get(rel)
            .map(|entry| entry.get_str("hash"))
            .unwrap_or("");
        if cached_hash != hash {
            stale.push(rel.clone());
        }
    }

    let mut deleted = Vec::new();
    for old_path in cache_entries.keys() {
        if !current_set.contains(old_path.as_str()) {
            deleted.push(old_path.clone());
        }
    }

    if !stale.is_empty() || !deleted.is_empty() || !missing_artifacts.is_empty() {
        eprintln!(
            "INDEX CHECK FAILED: stale={}, deleted={}, missing_artifacts={}",
            stale.len(),
            deleted.len(),
            missing_artifacts.len()
        );
        if !stale.is_empty() {
            eprintln!(
                "  Stale sample: {}",
                stale
                    .iter()
                    .take(10)
                    .cloned()
                    .collect::<Vec<_>>()
                    .join(", ")
            );
        }
        eprintln!("  Run `npm run index:build` to refresh.");
        return false;
    }

    println!(
        "INDEX CHECK PASS: {} indexed source files are fresh and synchronized (verified by Rust CLI).",
        current_files.len()
    );
    true
}
