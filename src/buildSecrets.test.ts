// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Vite inlines every `import.meta.env` variable it is given into the build,
 * so an API key passed that way ends up in the installers. Keys must be
 * entered in the app instead (see src/main/credentials).
 */

const root = path.resolve(__dirname, '..');

const sourceFiles = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const file = path.join(folder, name);
    if (statSync(file).isDirectory()) {
      return name === 'node_modules' ? [] : sourceFiles(file);
    }
    return /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(name) ? [file] : [];
  });

const relative = (file: string): string =>
  path.relative(root, file).split(path.sep).join('/');

describe('no API key is compiled into a build', () => {
  it('reads no build-time environment variables in the app', () => {
    const offenders = sourceFiles(path.join(root, 'src'))
      .filter((file) => !file.endsWith('.test.ts'))
      .filter((file) => readFileSync(file, 'utf8').includes('import.meta.env'))
      .map(relative);
    expect(offenders).toEqual([]);
  });

  it('declares no build-time variables', () => {
    const declarations = readFileSync(path.join(root, 'env.d.ts'), 'utf8');
    expect(declarations).not.toMatch(/\b(?:MAIN_|PRELOAD_|RENDERER_)?VITE_\w+/);
  });

  it('defines no constants or env prefixes in the build configuration', () => {
    const config = readFileSync(
      path.join(root, 'electron.vite.config.ts'),
      'utf8',
    );
    expect(config).not.toMatch(/\bdefine\s*:/);
    expect(config).not.toMatch(/\benvPrefix\s*:/);
    expect(config).not.toMatch(/loadEnv\s*\(/);
  });
});
