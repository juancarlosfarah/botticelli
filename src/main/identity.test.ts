// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

import { APP_ID } from './identity';

const root = path.resolve(__dirname, '../..');
const builderConfig = readFileSync(
  path.join(root, 'electron-builder.yml'),
  'utf8',
);
const packageJson = JSON.parse(
  readFileSync(path.join(root, 'package.json'), 'utf8'),
);

describe("the app's identity", () => {
  it('is the one the installers give the app', () => {
    const appId = builderConfig.match(/^appId: (\S+)$/m)?.[1];
    expect(appId).toBe(APP_ID);
  });

  it('has one name, which Electron and electron-builder both read', () => {
    expect(packageJson.productName).toBe('Botticelli');
    // electron-builder would name the app after this one, and Electron would
    // name its data folder after package.json's
    expect(builderConfig).not.toMatch(/^productName:/m);
  });
});
