// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { YarnBerryNodeModulesCollector } from 'app-builder-lib/out/node-module-collector/yarnBerryNodeModulesCollector';
import { describe, expect, it } from 'vitest';

// `npm list` on a package that depends on ms and has electron as a peer: it
// resolves both, and `_dependencies` has only the one the package declares
const listed = {
  _dependencies: { ms: '2.1.3' },
  dependencies: { ms: { version: '2.1.3' }, electron: { version: '45.8.2' } },
};

const ships = (name: string): boolean =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (YarnBerryNodeModulesCollector.prototype as any).isProdDependency(
    name,
    listed,
  );

describe('electron-builder, as patched in .yarn/patches', () => {
  // if this fails after an upgrade, make the patch again for the new version:
  // without it, the installers contain Electron twice, TypeScript and more
  it('ships what packages depend on, not their peers', () => {
    expect(ships('ms')).toBe(true);
    expect(ships('electron')).toBe(false);
  });
});
