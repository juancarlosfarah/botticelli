// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
'use strict';

const { readFileSync } = require('node:fs');

/**
 * Packs the app as its installers hold it, with three differences: the guard
 * of the tests (`app/bootstrap.cjs`) starts first, the copy has a name of its
 * own, so that it never shares a folder or a keychain item with a real one,
 * and Playwright may connect to it. Nothing is downloaded, and no certificate
 * is used.
 */
const NAME = 'botticelli-e2e';

// Playwright needs `--inspect`, which the app may refuse once it is packed
const REFUSES = /^electronFuses:/m.test(
  readFileSync('electron-builder.yml', 'utf8'),
);

module.exports = {
  extends: 'electron-builder.yml',
  appId: `org.example.${NAME}`,
  productName: NAME,
  extraMetadata: { name: NAME, productName: NAME, main: 'e2e/bootstrap.cjs' },
  files: [{ from: 'e2e/app', to: 'e2e', filter: ['bootstrap.cjs'] }],
  directories: { output: 'e2e/.build/packed' },
  // the one that is installed already
  electronDist: 'node_modules/electron/dist',
  mac: { identity: null },
  win: { executableName: NAME, signAndEditExecutable: false },
  ...(REFUSES && { electronFuses: { enableNodeCliInspectArguments: true } }),
};
