#!/usr/bin/env node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const TARGET_DIR = join(process.cwd(), 'src/app/features/shell/glasscn');
const FORBIDDEN_PATTERNS = [
  { name: 'hardcoded hex color', regex: /#[0-9a-fA-F]{3,8}\b/g },
  { name: 'hardcoded rgba()', regex: /\brgba\s*\(/g },
  { name: 'hardcoded backdrop-filter blur', regex: /backdrop-filter\s*:\s*blur\s*\(/g },
  { name: 'hardcoded box-shadow', regex: /box-shadow\s*:\s*[^v]/g }
];

const files = readdirSync(TARGET_DIR).filter(f => f.endsWith('.ts'));
const violations = [];

for (const file of files) {
  const fullPath = join(TARGET_DIR, file);
  const lines = readFileSync(fullPath, 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.regex.test(line)) {
        violations.push(`${file}:${idx + 1} — ${rule.name}: ${line.trim()}`);
      }
      rule.regex.lastIndex = 0;
    }
  });
}

if (violations.length > 0) {
  console.error(`GLASSCN TOKEN CHECK FAILED (${violations.length} violation(s)):`);
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log(`GLASSCN TOKEN CHECK PASS: ${files.length} Glasscn files verified (0 hardcoded colors/blur/shadows).`);
