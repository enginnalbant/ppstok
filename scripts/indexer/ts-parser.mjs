import ts from 'typescript';

function getLine(sf, pos) {
  return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

function getVisibility(node) {
  const mods = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
  if (!mods) return 'internal';
  if (mods.some(m => m.kind === ts.SyntaxKind.PrivateKeyword)) return 'private';
  if (mods.some(m => m.kind === ts.SyntaxKind.ProtectedKeyword)) return 'protected';
  if (mods.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) return 'exported';
  if (mods.some(m => m.kind === ts.SyntaxKind.PublicKeyword)) return 'public';
  return 'internal';
}

function getSignature(node, text) {
  const start = node.getStart();
  const body = node.body || node.initializer;
  const end = body ? body.getStart() : Math.min(node.getEnd(), start + 140);
  return text.slice(start, end).replace(/\s+/g, ' ').trim().slice(0, 160);
}

function extractAngularMeta(node, sf) {
  const decorators = ts.canHaveDecorators(node) ? ts.getDecorators(node) : undefined;
  if (!decorators) return null;
  for (const dec of decorators) {
    if (!ts.isCallExpression(dec.expression)) continue;
    const decName = dec.expression.expression.getText(sf);
    if (decName === 'Component' || decName === 'Injectable') {
      const arg = dec.expression.arguments[0];
      const meta = { decorator: decName };
      if (arg && ts.isObjectLiteralExpression(arg)) {
        for (const prop of arg.properties) {
          if (!ts.isPropertyAssignment(prop)) continue;
          const key = prop.name.getText(sf);
          if (key === 'selector' || key === 'templateUrl' || key === 'providedIn') {
            meta[key] = prop.initializer.getText(sf).replace(/^['"]|['"]$/g, '');
          }
        }
      }
      return meta;
    }
  }
  return null;
}

export function parseTypeScriptFile(relPath, content) {
  const sf = ts.createSourceFile(relPath, content, ts.ScriptTarget.Latest, true);
  const symbols = [];
  const imports = [];
  const exportsList = [];
  const dynamicDeps = [];
  const testSuites = [];
  const testCases = [];
  const firestoreCollections = new Set();
  const externalApis = [];

  function visit(node, parentName = null) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text;
      const isTypeOnly = Boolean(node.importClause?.isTypeOnly);
      const named = [];
      if (node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
        for (const el of node.importClause.namedBindings.elements) named.push(el.name.text);
      }
      imports.push({ specifier: spec, is_type_only: isTypeOnly, symbols: named, kind: 'confirmed_static' });
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      imports.push({ specifier: node.moduleSpecifier.text, is_type_only: Boolean(node.isTypeOnly), symbols: ['*'], kind: 'confirmed_static' });
    } else if (ts.isCallExpression(node)) {
      const exprText = node.expression.getText(sf);
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
        dynamicDeps.push({ specifier: node.arguments[0].text, kind: 'runtime_dynamic' });
      }
      if (exprText === 'describe' && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
        testSuites.push(node.arguments[0].text);
      }
      if ((exprText === 'it' || exprText === 'test') && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
        testCases.push({ name: node.arguments[0].text, line: getLine(sf, node.getStart(sf)) });
      }
      if ((exprText === 'collection' || exprText === 'doc') && node.arguments[1] && ts.isStringLiteral(node.arguments[1])) {
        firestoreCollections.add(node.arguments[1].text);
      }
      if (exprText === 'fetch' && node.arguments[0]) {
        externalApis.push({ call: 'fetch', target: node.arguments[0].getText(sf).slice(0, 100), line: getLine(sf, node.getStart(sf)) });
      }
    }

    if (ts.isClassDeclaration(node) && node.name) {
      const name = node.name.text;
      const angularMeta = extractAngularMeta(node, sf);
      const vis = getVisibility(node);
      if (vis === 'exported') exportsList.push(name);
      symbols.push({
        symbol: name,
        type: angularMeta?.decorator === 'Component' ? 'component' : angularMeta?.decorator === 'Injectable' ? 'service' : 'class',
        file: relPath,
        start_line: getLine(sf, node.getStart(sf)),
        end_line: getLine(sf, node.getEnd()),
        parent: parentName,
        visibility: vis,
        signature: getSignature(node, content),
        ...(angularMeta ? { angular: angularMeta } : {})
      });
      for (const member of node.members) {
        if (ts.isMethodDeclaration(member) && member.name) {
          symbols.push({
            symbol: member.name.getText(sf),
            type: 'method',
            file: relPath,
            start_line: getLine(sf, member.getStart(sf)),
            end_line: getLine(sf, member.getEnd()),
            parent: name,
            visibility: getVisibility(member),
            signature: getSignature(member, content)
          });
        } else if (ts.isPropertyDeclaration(member) && member.name && member.initializer) {
          const initText = member.initializer.getText(sf);
          if (/^(signal|computed|input|output|viewChild)\b/.test(initText)) {
            const propKind = initText.startsWith('computed') ? 'computed' : initText.startsWith('signal') ? 'signal' : 'angular-prop';
            symbols.push({
              symbol: member.name.getText(sf),
              type: propKind,
              file: relPath,
              start_line: getLine(sf, member.getStart(sf)),
              end_line: getLine(sf, member.getEnd()),
              parent: name,
              visibility: getVisibility(member),
              signature: member.name.getText(sf) + ' = ' + propKind
            });
          }
        }
      }
      return;
    }

    if (ts.isFunctionDeclaration(node) && node.name) {
      const name = node.name.text;
      const vis = getVisibility(node);
      if (vis === 'exported') exportsList.push(name);
      symbols.push({
        symbol: name,
        type: 'function',
        file: relPath,
        start_line: getLine(sf, node.getStart(sf)),
        end_line: getLine(sf, node.getEnd()),
        parent: parentName,
        visibility: vis,
        signature: getSignature(node, content)
      });
    } else if (ts.isInterfaceDeclaration(node)) {
      const vis = getVisibility(node);
      if (vis === 'exported') exportsList.push(node.name.text);
      symbols.push({
        symbol: node.name.text,
        type: 'interface',
        file: relPath,
        start_line: getLine(sf, node.getStart(sf)),
        end_line: getLine(sf, node.getEnd()),
        parent: parentName,
        visibility: vis,
        signature: `interface ${node.name.text}`
      });
    } else if (ts.isTypeAliasDeclaration(node)) {
      const vis = getVisibility(node);
      if (vis === 'exported') exportsList.push(node.name.text);
      symbols.push({
        symbol: node.name.text,
        type: 'type',
        file: relPath,
        start_line: getLine(sf, node.getStart(sf)),
        end_line: getLine(sf, node.getEnd()),
        parent: parentName,
        visibility: vis,
        signature: `type ${node.name.text}`
      });
    } else if (ts.isVariableStatement(node)) {
      const vis = getVisibility(node);
      if (vis === 'exported') {
        for (const decl of node.declarationList.declarations) {
          if (ts.isIdentifier(decl.name)) {
            exportsList.push(decl.name.text);
            symbols.push({
              symbol: decl.name.text,
              type: 'constant',
              file: relPath,
              start_line: getLine(sf, decl.getStart(sf)),
              end_line: getLine(sf, decl.getEnd()),
              parent: parentName,
              visibility: vis,
              signature: `const ${decl.name.text}`
            });
          }
        }
      }
    }

    ts.forEachChild(node, child => visit(child, parentName));
  }

  visit(sf);
  return {
    symbols,
    imports,
    exports: exportsList,
    dynamic_deps: dynamicDeps,
    test_suites: testSuites,
    test_cases: testCases,
    firestore_collections: [...firestoreCollections],
    external_apis: externalApis
  };
}
