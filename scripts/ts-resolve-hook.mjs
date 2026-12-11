import { register } from 'node:module';

const loaderCode = `
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve as pathResolve } from 'node:path';

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('.') && !specifier.endsWith('.ts') && !specifier.endsWith('.js') && context.parentURL) {
    const parentDir = dirname(fileURLToPath(context.parentURL));
    const tsPath = pathResolve(parentDir, specifier + '.ts');
    if (existsSync(tsPath)) {
      return { url: pathToFileURL(tsPath).href, shortCircuit: true };
    }
    const idxPath = pathResolve(parentDir, specifier, 'index.ts');
    if (existsSync(idxPath)) {
      return { url: pathToFileURL(idxPath).href, shortCircuit: true };
    }
  }
  return nextResolve(specifier, context);
}
`;

register(`data:text/javascript;base64,${Buffer.from(loaderCode).toString('base64')}`, import.meta.url);
