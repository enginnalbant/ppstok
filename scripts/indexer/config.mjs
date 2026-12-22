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
  '.DS_Store',
  '.git',
  'repo-tree-index.json'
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
  '.wasm', '.png', '.jpg', '.jpeg', '.gif', '.ico', '.webp', '.svg', '.avif',
  '.pdf', '.zip', '.tar', '.gz', '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.mp4', '.mp3', '.wav', '.ogg', '.mov', '.webm', '.icns', '.psd',
  '.o', '.rlib', '.so', '.bin'
]);

export const SUPPORTED_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.mjs', '.cjs',
  '.rs', '.py', '.sql', '.html', '.css', '.scss',
  '.json', '.toml', '.yml', '.yaml', '.md', '.mdc',
  '.rules', '.sh', '.webmanifest'
]);

export function detectLanguage(relPath) {
  const base = relPath.split('/').pop() || '';
  if (base === 'Dockerfile' || base.endsWith('.Dockerfile')) return 'dockerfile';
  const ext = extname(relPath).toLowerCase();
  const map = {
    '.ts': 'typescript',
    '.tsx': 'typescript',
    '.js': 'javascript',
    '.mjs': 'javascript',
    '.cjs': 'javascript',
    '.rs': 'rust',
    '.py': 'python',
    '.sql': 'sql',
    '.html': 'html',
    '.css': 'css',
    '.scss': 'scss',
    '.json': 'json',
    '.toml': 'toml',
    '.yml': 'yaml',
    '.yaml': 'yaml',
    '.md': 'markdown',
    '.mdc': 'markdown',
    '.rules': 'firestore-rules',
    '.sh': 'shell',
    '.webmanifest': 'json'
  };
  return map[ext] || 'unknown';
}

export function classifyModule(relPath) {
  if (relPath.startsWith('references/frontend-design/')) {
    const refRepo = relPath.split('/')[2];
    return refRepo ? `references/${refRepo}` : 'references';
  }
  if (relPath.startsWith('references/')) return 'references';
  if (relPath.startsWith('rust/crates/')) {
    const crate = relPath.split('/')[2];
    return crate ? `rust/${crate}` : 'rust-workspace';
  }
  if (relPath.startsWith('rust/')) return 'rust-workspace';
  if (relPath.startsWith('services/')) {
    const svc = relPath.split('/')[1];
    return svc ? `services/${svc}` : 'services';
  }
  if (relPath.startsWith('backend/')) {
    const sub = relPath.split('/')[1];
    return sub && !sub.includes('.') ? `backend/${sub}` : 'backend';
  }
  if (relPath.startsWith('database/')) {
    const sub = relPath.split('/')[1];
    return sub ? `database/${sub}` : 'database';
  }
  if (relPath.startsWith('infrastructure/')) return 'infrastructure';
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
  if (relPath.startsWith('.github/') || relPath.startsWith('.cursor/') || relPath.startsWith('.kiro/')) return 'ai-governance';
  if (relPath.startsWith('docs/')) {
    const sub = relPath.split('/')[1];
    return sub && !sub.endsWith('.md') ? `docs/${sub}` : 'docs';
  }
  if (/^(AGENTS|CLAUDE|GEMINI|AI_WORKFLOW|AI_CHANGE_PROTOCOL|AI_INDEX_POLICY)\.md$/.test(relPath)) return 'ai-governance';
  return 'root-config';
}

export function classifyLayer(relPath) {
  if (relPath.startsWith('references/frontend-design/')) return 'design-reference';
  const base = relPath.split('/').pop() || '';
  if (
    relPath.endsWith('.spec.ts') ||
    relPath.endsWith('/tests.rs') ||
    relPath.endsWith('/tests_core.rs') ||
    relPath.endsWith('/tests_extended.rs') ||
    relPath.includes('/tests/')
  ) {
    return 'test';
  }
  if (base === 'Dockerfile' || base.endsWith('.Dockerfile')) return 'container';
  if (relPath.endsWith('.sql')) return 'database-schema';
  if (relPath.endsWith('.py')) return 'python-service';
  if (relPath.endsWith('.md') || relPath.endsWith('.mdc')) return 'documentation';
  if (relPath.startsWith('rust/crates/siparis-cli/') && relPath.endsWith('.rs')) return 'rust-cli';
  if (relPath.startsWith('rust/crates/siparis-domain/') && relPath.endsWith('.rs')) return 'rust-domain';
  if (relPath.endsWith('.rs')) return 'rust-wasm-engine';
  if (relPath.includes('/models/')) return 'model';
  if (relPath.includes('/database/') || relPath.startsWith('backend/db/')) return 'database';
  if (relPath.includes('/state/')) return 'state';
  if (relPath.includes('/wasm/')) return 'wasm-bridge';
  if (relPath.includes('/domain/') || relPath.includes('/logic/')) return 'business-logic';
  if (relPath.endsWith('.service.ts')) return 'service';
  if (relPath.endsWith('.utils.ts')) return 'utility';
  if (relPath.endsWith('.barrel.ts') || relPath.endsWith('/index.ts')) return 'barrel';
  if (relPath.includes('/modals/')) return 'ui-modal';
  if (relPath.endsWith('.component.ts') || relPath.endsWith('.component.html') || relPath === 'src/app/app.ts' || relPath === 'src/app/app.html') return 'ui-component';
  if (relPath.startsWith('scripts/') || relPath.startsWith('.github/') || relPath.startsWith('infrastructure/')) return 'infrastructure';
  return 'config';
}

export function isSensitiveFile(fileName) {
  return SENSITIVE_PATTERNS.some(re => re.test(fileName));
}
