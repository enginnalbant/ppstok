use crate::{arch_check, arch_graph, json_mini, sha256};

#[test]
fn sha256_matches_nist_test_vectors() {
    assert_eq!(
        sha256::digest_hex(b""),
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
    assert_eq!(
        sha256::digest_hex(b"abc"),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    assert_eq!(sha256::short_sha256(b"abc"), "ba7816bf8f01cfea");
}

#[test]
fn json_mini_parses_nested_objects_arrays_and_unicode() {
    let raw = r#"{"ok": true, "count": 42, "city": "İstanbul", "items": [{"name": "a\nb"}]}"#;
    let val = json_mini::parse(raw).unwrap();
    assert_eq!(val.get_u64("count"), 42);
    assert_eq!(val.get_str("city"), "İstanbul");
    let items = val.get("items").unwrap().as_array().unwrap();
    assert_eq!(items[0].get_str("name"), "a\nb");
}

#[test]
fn arch_helpers_handle_utf8_and_effective_lines() {
    let sample = "// Örnek Türkçe yorum: Şişli Çelik\nimport { X } from './foo';\n\nexport const y = 'İstanbul';\n";
    assert_eq!(arch_check::count_effective_lines(sample), 2);
    assert_eq!(arch_graph::extract_relative_imports(sample), vec!["./foo"]);
}
