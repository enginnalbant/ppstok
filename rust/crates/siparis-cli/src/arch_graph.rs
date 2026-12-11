//! Import graph extraction, cycle detection, and layer boundary checks for `arch-check`.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Component, Path, PathBuf};

pub fn normalize_path(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            c => out.push(c),
        }
    }
    out
}

pub fn extract_relative_imports(content: &str) -> Vec<String> {
    let mut specs = Vec::new();
    let bytes = content.as_bytes();
    let mut i = 0usize;
    while i < bytes.len() {
        let kw_len = if bytes[i..].starts_with(b"from") {
            4
        } else if bytes[i..].starts_with(b"import") {
            6
        } else {
            i += 1;
            continue;
        };
        let prev_ok = i == 0 || (!bytes[i - 1].is_ascii_alphanumeric() && bytes[i - 1] != b'_');
        let next_b = bytes.get(i + kw_len).copied().unwrap_or(b' ');
        let next_ok = !next_b.is_ascii_alphanumeric() && next_b != b'_';
        if !prev_ok || !next_ok {
            i += 1;
            continue;
        }
        let mut j = i + kw_len;
        while j < bytes.len() && matches!(bytes[j], b' ' | b'\t' | b'\r' | b'\n' | b'(') {
            j += 1;
        }
        if let Some(&quote @ (b'\'' | b'"')) = bytes.get(j) {
            let start = j + 1;
            if let Some(end_rel) = bytes[start..].iter().position(|&b| b == quote) {
                if let Ok(spec) = std::str::from_utf8(&bytes[start..start + end_rel]) {
                    if spec.starts_with('.') {
                        specs.push(spec.to_string());
                    }
                }
                i = start + end_rel + 1;
                continue;
            }
        }
        i += kw_len;
    }
    specs
}

pub fn build_import_graph(root: &Path, ts_files: &[String]) -> BTreeMap<String, Vec<String>> {
    let file_set: BTreeSet<String> = ts_files.iter().cloned().collect();
    let mut graph: BTreeMap<String, Vec<String>> = BTreeMap::new();

    for rel in ts_files {
        let abs = root.join(rel);
        let content = fs::read_to_string(&abs).unwrap_or_default();
        let parent = Path::new(rel).parent().unwrap_or_else(|| Path::new(""));
        let mut deps = Vec::new();

        for spec in extract_relative_imports(&content) {
            let base = normalize_path(&parent.join(&spec));
            let base_str = base.to_string_lossy().replace('\\', "/");
            let cands = [
                base_str.clone(),
                format!("{base_str}.ts"),
                format!("{base_str}/index.ts"),
            ];
            for cand in cands {
                if file_set.contains(&cand) {
                    deps.push(cand);
                    break;
                }
            }
        }
        graph.insert(rel.clone(), deps);
    }
    graph
}

pub fn detect_cycles(graph: &BTreeMap<String, Vec<String>>) -> Vec<Vec<String>> {
    fn dfs(
        node: &str,
        graph: &BTreeMap<String, Vec<String>>,
        visited: &mut BTreeSet<String>,
        stack: &mut BTreeSet<String>,
        path: &mut Vec<String>,
        cycles: &mut Vec<Vec<String>>,
    ) {
        visited.insert(node.to_string());
        stack.insert(node.to_string());
        if let Some(deps) = graph.get(node) {
            for next in deps {
                if !visited.contains(next) {
                    path.push(next.clone());
                    dfs(next, graph, visited, stack, path, cycles);
                    path.pop();
                } else if stack.contains(next) {
                    if let Some(pos) = path.iter().position(|p| p == next) {
                        let mut cyc = path[pos..].to_vec();
                        cyc.push(next.clone());
                        cycles.push(cyc);
                    }
                }
            }
        }
        stack.remove(node);
    }

    let mut visited = BTreeSet::new();
    let mut stack = BTreeSet::new();
    let mut cycles = Vec::new();
    for node in graph.keys() {
        if !visited.contains(node) {
            let mut path = vec![node.clone()];
            dfs(
                node,
                graph,
                &mut visited,
                &mut stack,
                &mut path,
                &mut cycles,
            );
        }
    }
    cycles
}

pub fn detect_boundary_violations(
    graph: &BTreeMap<String, Vec<String>>,
) -> Vec<(String, String, &'static str)> {
    let mut violations = Vec::new();
    for (from, deps) in graph {
        for to in deps {
            if from.starts_with("src/app/models/")
                && (to.starts_with("src/app/core/")
                    || to.starts_with("src/app/features/")
                    || to == "src/app/app.ts")
            {
                violations.push((
                    from.clone(),
                    to.clone(),
                    "models must not import core, features, or app.ts",
                ));
            } else if from.starts_with("src/app/core/")
                && (to.starts_with("src/app/features/") || to == "src/app/app.ts")
            {
                violations.push((
                    from.clone(),
                    to.clone(),
                    "core must not import features or app.ts",
                ));
            } else if from.starts_with("src/app/features/") && to == "src/app/app.ts" {
                violations.push((from.clone(), to.clone(), "features must not import app.ts"));
            }
        }
    }
    violations
}
