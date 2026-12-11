export function parseRustFile(relPath, content) {
  const lines = content.split('\n');
  const symbols = [];
  const imports = [];
  const exportsList = [];
  const wasmExports = [];
  const testCases = [];

  let pendingTest = false;
  let pendingNoMangle = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const lineNo = i + 1;

    if (trimmed.startsWith('#[test]')) {
      pendingTest = true;
      continue;
    }
    if (trimmed.startsWith('#[no_mangle]')) {
      pendingNoMangle = true;
      continue;
    }

    const modMatch = trimmed.match(/^(pub\s+)?mod\s+([a-zA-Z0-9_]+)\s*;/);
    if (modMatch) {
      imports.push({ specifier: `./${modMatch[2]}.rs`, is_type_only: false, symbols: [modMatch[2]], kind: 'confirmed_static' });
      continue;
    }

    const useMatch = trimmed.match(/^(?:pub\s+)?use\s+([^;]+);/);
    if (useMatch) {
      imports.push({ specifier: useMatch[1].trim(), is_type_only: false, symbols: [], kind: 'confirmed_static' });
      continue;
    }

    const fnMatch = trimmed.match(/^(pub\s+)?(?:unsafe\s+)?(?:extern\s+"C"\s+)?fn\s+([a-zA-Z0-9_]+)\s*\(/);
    if (fnMatch) {
      const isPub = Boolean(fnMatch[1]);
      const name = fnMatch[2];
      const endLine = findBlockEnd(lines, i);
      const isExternC = trimmed.includes('extern "C"') || pendingNoMangle;

      let sig = trimmed;
      let k = i;
      while (!sig.includes('{') && k + 1 < lines.length && k < i + 10) {
        k++;
        sig += ' ' + lines[k].trim();
      }
      sig = sig.replace(/\{.*$/, '').replace(/\s+/g, ' ').trim();

      if (isPub) exportsList.push(name);
      if (isExternC) {
        wasmExports.push({
          symbol: name,
          file: relPath,
          start_line: lineNo,
          end_line: endLine,
          signature: sig.slice(0, 180)
        });
      }
      if (pendingTest) {
        testCases.push({ name, line: lineNo });
      }
      symbols.push({
        symbol: name,
        type: isExternC ? 'wasm-export' : pendingTest ? 'rust-test' : 'function',
        file: relPath,
        start_line: lineNo,
        end_line: endLine,
        parent: null,
        visibility: isPub ? 'exported' : 'internal',
        signature: sig.slice(0, 160)
      });
      pendingTest = false;
      pendingNoMangle = false;
      continue;
    }

    const typeMatch = trimmed.match(/^(pub\s+)?(struct|enum|trait|const)\s+([a-zA-Z0-9_]+)/);
    if (typeMatch) {
      const isPub = Boolean(typeMatch[1]);
      const kind = typeMatch[2];
      const name = typeMatch[3];
      const endLine = kind === 'const' ? lineNo : findBlockEnd(lines, i);
      if (isPub) exportsList.push(name);
      symbols.push({
        symbol: name,
        type: kind,
        file: relPath,
        start_line: lineNo,
        end_line: endLine,
        parent: null,
        visibility: isPub ? 'exported' : 'internal',
        signature: trimmed.replace(/\{.*$/, '').trim().slice(0, 160)
      });
    }

    if (trimmed.length > 0 && !trimmed.startsWith('#[')) {
      pendingTest = false;
      pendingNoMangle = false;
    }
  }

  return {
    symbols,
    imports,
    exports: exportsList,
    wasm_exports: wasmExports,
    test_suites: testCases.length ? ['cargo test'] : [],
    test_cases: testCases,
    dynamic_deps: [],
    firestore_collections: [],
    external_apis: []
  };
}

function findBlockEnd(lines, startIdx) {
  let depth = 0;
  let seenOpen = false;
  for (let i = startIdx; i < lines.length; i++) {
    for (const ch of lines[i]) {
      if (ch === '{') {
        depth++;
        seenOpen = true;
      } else if (ch === '}') {
        depth--;
        if (seenOpen && depth <= 0) return i + 1;
      }
    }
  }
  return startIdx + 1;
}
