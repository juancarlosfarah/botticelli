// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * electron-builder's afterSign hook (see electron-builder.yml).
 *
 * A macOS build that was not signed with a Developer ID is signed ad hoc
 * (`codesign --sign -`), so that its signature is valid: Apple silicon does
 * not run code whose signature is broken, and Gatekeeper calls such an app
 * "damaged" instead of letting people open it. electron-builder signs ad hoc
 * only when `mac.identity` is `-`, and then even when a Developer ID is there.
 * Builds signed with a Developer ID are left as they are.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const codesign = (args, stdio = 'inherit') =>
  execFileSync('codesign', args, { stdio });

exports.default = async function afterSign(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const app = path.join(
    context.appOutDir,
    `${context.packager.appInfo.productFilename}.app`,
  );

  try {
    codesign(['--verify', '--deep', '--strict', app], 'ignore');
    return; // signed by electron-builder
  } catch {
    // unsigned, or its signature no longer matches: sign ad hoc
  }

  console.log(`  • signing ad hoc, without a Developer ID  app=${app}`);
  // the speech-to-text programs are not where --deep looks for code
  const bin = path.join(app, 'Contents', 'Resources', 'bin');
  if (fs.existsSync(bin)) {
    for (const name of fs.readdirSync(bin)) {
      codesign(['--force', '--sign', '-', path.join(bin, name)]);
    }
  }
  codesign(['--force', '--deep', '--sign', '-', app]);
  codesign(['--verify', '--deep', '--strict', app]);
};
