import { extname } from 'node:path';

export const INDEXER_VERSION = '1.0.0';
export const SCHEMA_VERSION = '1.0.0';

export const EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  '.angular',
  '.git',
  'target',
  'build',
  'coverage',
  '.venv',
  'venv',
  '__pycache__',
  '.playwright-cli'
]);

export const EXCLUDED_FILES = new Set([
  'package-lock.json',
  'Cargo.lock',
  '.DS_Store'
]);

export const SENSITIVE_PATTERNS = [
  /^\.env(\..+)?$/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /credentials.*\.json$/i,
  /firebase-applet-config\.json$/i
];

export const BINARY_EXTENSIONS = new Set([
  '.wasm', '.png', '.jpg', '.jpeg', '.gif', '.ico', '.webp', '.svg',
  '.pdf', '.zip', '.tar', '.gz', '.woff', '.woff2', '.ttf', '.eot',
  '.mp4', '.mp3', '.o', '.rlib', '.so', '.bin'
]);

export const SUPPORTED_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.mjs', '.cjs',
  '.rs', '.html', '.css', '.scss',
  '.json', '.toml', '.yml', '.yaml', '.md', '.rules', '.sh'
]);

export function detectLanguage(relPath) {
  const ext = extname(relPath).toLowerCase();
  const map = {
    '.ts': 'typescript',
    '.tsx': 'typescript',
    '.js': 'javascript',
    '.mjs': 'javascript',
    '.cjs': 'javascript',
    '.rs': 'rust',
    '.html': 'html',
    '.css': 'css',
    '.scss': 'scss',
    '.json': 'json',
    '.toml': 'toml',
    '.yml': 'yaml',
    '.yaml': 'yaml',
    '.md': 'markdown',
    '.rules': 'firestore-rules',
    '.sh': 'shell'
  };
  return map[ext] || 'unknown';
}

export function classifyModule(relPath) {
  if (relPath.startsWith('rust/crates/')) {
    const crate = relPath.split('/')[2];
    return crate ? `rust/${crate}` : 'rust-workspace';
  }
  if (relPath.startsWith('rust/')) return 'rust-workspace';
  if (relPath.startsWith('src/app/models/')) return 'models';
  if (relPath.startsWith('src/app/core/')) {
    const sub = relPath.split('/')[3];
    return sub ? `core/${sub}` : 'core';
  }
  if (relPath.startsWith('src/app/features/')) {
    const sub = relPath.split('/')[3];
    return sub && !sub.endsWith('.ts') ? `features/${sub}` : 'features';
  }
  if (relPath.startsWith('src/app/')) return 'app-root';
  if (relPath.startsWith('src/')) return 'app-entry';
  if (relPath.startsWith('scripts/')) return 'tooling';
  if (relPath.startsWith('.github/')) return 'ci-cd';
  if (relPath.startsWith('docs/')) return 'docs';
  return 'root-config';
}

export function classifyLayer(relPath) {
  if (
    relPath.endsWith('.spec.ts') ||
    relPath.endsWith('/tests.rs') ||
    relPath.endsWith('/tests_core.rs') ||
    relPath.endsWith('/tests_extended.rs') ||
    relPath.includes('/tests/')
  ) {
    return 'test';
  }
  if (relPath.startsWith('rust/crates/siparis-cli/') && relPath.endsWith('.rs')) return 'rust-cli';
  if (relPath.startsWith('rust/crates/siparis-domain/') && relPath.endsWith('.rs')) return 'rust-domain';
  if (relPath.endsWith('.rs')) return 'rust-wasm-engine';
  if (relPath.includes('/models/')) return 'model';
  if (relPath.includes('/database/')) return 'database';
  if (relPath.includes('/state/')) return 'state';
  if (relPath.includes('/wasm/')) return 'wasm-bridge';
  if (relPath.includes('/domain/') || relPath.includes('/logic/')) return 'business-logic';
  if (relPath.endsWith('.service.ts')) return 'service';
  if (relPath.endsWith('.utils.ts')) return 'utility';
  if (relPath.endsWith('.barrel.ts') || relPath.endsWith('/index.ts')) return 'barrel';
  if (relPath.includes('/modals/')) return 'ui-modal';
  if (relPath.endsWith('.component.ts') || relPath.endsWith('.component.html') || relPath === 'src/app/app.ts' || relPath === 'src/app/app.html') return 'ui-component';
  if (relPath.startsWith('scripts/') || relPath.startsWith('.github/')) return 'infrastructure';
  return 'config';
}

export function isSensitiveFile(fileName) {
  return SENSITIVE_PATTERNS.some(re => re.test(fileName));
}
