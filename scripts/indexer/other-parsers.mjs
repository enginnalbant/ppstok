export function parseHtmlFile(relPath, content) {
  const usedComponents = new Set();
  for (const m of content.matchAll(/<(app-[a-z0-9-]+)\b/g)) {
    usedComponents.add(m[1]);
  }
  return {
    symbols: [],
    imports: [...usedComponents].map(tag => ({
      specifier: `selector:${tag}`,
      is_type_only: false,
      symbols: [tag],
      kind: 'confirmed_static'
    })),
    exports: [],
    dynamic_deps: [],
    test_suites: [],
    test_cases: [],
    firestore_collections: [],
    external_apis: []
  };
}

export function parseGenericFile(relPath, content, language) {
  const symbols = [];
  if (language === 'json' && relPath === 'firebase-blueprint.json') {
    try {
      const parsed = JSON.parse(content);
      for (const name of Object.keys(parsed.entities || {})) {
        symbols.push({
          symbol: name,
          type: 'firestore-entity',
          file: relPath,
          start_line: 1,
          end_line: 1,
          parent: null,
          visibility: 'exported',
          signature: `firestore entity ${name}`
        });
      }
    } catch {
      // ignore invalid json
    }
  }
  return {
    symbols,
    imports: [],
    exports: [],
    dynamic_deps: [],
    test_suites: [],
    test_cases: [],
    firestore_collections: [],
    external_apis: []
  };
}
