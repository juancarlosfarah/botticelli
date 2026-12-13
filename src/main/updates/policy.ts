// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { UpdateMode } from '@shared/interfaces/Setup';

/** Where the installers are published; the update feed reads the same releases. */
export const RELEASES_URL =
  'https://github.com/juancarlosfarah/botticelli/releases';

/**
 * What this copy of the app can do with a new version.
 *
 * - Windows installs it itself (NSIS).
 * - Linux installs it itself as an AppImage; a .deb is updated by
 *   downloading the new .deb.
 * - macOS installs it itself only when the build is signed with a Developer
 *   ID: Squirrel.Mac refuses unsigned updates. Unsigned builds open the
 *   release page instead.
 * - Development builds do nothing.
 */
export function updateMode({
  packaged,
  platform,
  appImage,
  macSigned,
}: {
  packaged: boolean;
  platform: NodeJS.Platform;
  appImage: boolean;
  macSigned: boolean;
}): UpdateMode {
  if (!packaged) return 'unavailable';
  switch (platform) {
    case 'win32':
      return 'install';
    case 'darwin':
      return macSigned ? 'install' : 'download-page';
    case 'linux':
      return appImage ? 'install' : 'download-page';
    default:
      return 'unavailable';
  }
}

/**
 * The page of one release. The version comes from the update feed, so the
 * address is built only from something that looks like a version.
 */
export function releasePage(version: string): string {
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/.test(version)
    ? `${RELEASES_URL}/tag/v${version}`
    : RELEASES_URL;
}

/**
 * Whether the build was signed for macOS. The build workflow writes
 * `"botticelliBuild": { "macSigned": true }` into the packaged package.json
 * when it signs with a Developer ID.
 */
export function isMacSigned(packageJson: unknown): boolean {
  if (typeof packageJson !== 'object' || packageJson === null) return false;
  const build = (packageJson as { botticelliBuild?: unknown }).botticelliBuild;
  if (typeof build !== 'object' || build === null) return false;
  const signed = (build as { macSigned?: unknown }).macSigned;
  return signed === true || signed === 'true';
}
