// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
'use strict';

/**
 * Packs the app as its installers hold it, with two differences: the guard of
 * the tests (`app/bootstrap.cjs`) starts first, and the copy has a name of
 * its own, so that it never shares a folder or a keychain item with a real
 * one. Nothing is downloaded, and no certificate is used.
 */
const NAME = 'botticelli-e2e';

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
};
