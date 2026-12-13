#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The macOS installers are built on two runners, one per architecture, and
 * each build writes its own latest-mac.yml. electron-updater reads one file
 * that lists the downloads of both, and picks the one for the Mac it runs on.
 * This writes that file.
 *
 *   node scripts/merge-latest-mac.mjs <x64/latest-mac.yml> <arm64/latest-mac.yml> <output>
 */
import yaml from 'js-yaml';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Lists the files of both builds. The top-level `path` and `sha512`, which
 * older updaters read, stay those of the first (Intel) build.
 */
export function mergeLatestMac(intel, appleSilicon) {
  if (intel.version !== appleSilicon.version) {
    throw new Error(
      `The builds have different versions: ${intel.version} and ${appleSilicon.version}.`,
    );
  }
  const files = [...(intel.files ?? []), ...(appleSilicon.files ?? [])];
  const urls = new Set();
  for (const file of files) {
    if (urls.has(file.url)) throw new Error(`${file.url} is listed twice.`);
    urls.add(file.url);
  }
  if (!files.some((file) => /arm64/.test(file.url))) {
    throw new Error('The Apple silicon build lists no arm64 download.');
  }
  return { ...appleSilicon, ...intel, files };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [intelPath, appleSiliconPath, output] = process.argv.slice(2);
  if (!output) {
    console.error(
      'usage: merge-latest-mac.mjs <x64/latest-mac.yml> <arm64/latest-mac.yml> <output>',
    );
    process.exit(2);
  }
  const read = (file) => yaml.load(fs.readFileSync(file, 'utf8'));
  const merged = mergeLatestMac(read(intelPath), read(appleSiliconPath));
  fs.writeFileSync(output, yaml.dump(merged, { lineWidth: -1 }));
  console.log(`${output}: ${merged.files.map((file) => file.url).join(', ')}`);
}
