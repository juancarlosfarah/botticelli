# Building and releasing Botticelli

This page is for maintainers. People who want to use Botticelli should read
[Installing Botticelli](installing.md).

## What the build workflow does

[`.github/workflows/build.yml`](../.github/workflows/build.yml) runs on every
pull request, on every push to `main` and on version tags (`v1.2.3`).

1. **Tests**: `yarn test` on Linux.
2. **Installers**, one job per platform, each on its own kind of machine:

   | Platform             | Runner           | Files                                                                                   |
   | -------------------- | ---------------- | --------------------------------------------------------------------------------------- |
   | macOS, Apple silicon | `macos-15`       | `botticelli-<version>-mac-arm64.dmg` and `.zip`                                         |
   | macOS, Intel         | `macos-15-intel` | `botticelli-<version>-mac-x64.dmg` and `.zip`                                           |
   | Windows, 64-bit      | `windows-2022`   | `botticelli-<version>-win-x64-setup.exe`                                                |
   | Linux, 64-bit        | `ubuntu-22.04`   | `botticelli-<version>-linux-x86_64.AppImage` and `botticelli-<version>-linux-amd64.deb` |

   Each job builds whisper.cpp, puts it and ffmpeg in the installer (see
   [Voice input](#voice-input)), and transcribes whisper.cpp's sample
   recording with them, the way the app does, before packaging. A build
   whose voice input does not work fails.

3. On pull requests and on `main`, the installers are kept as workflow
   artifacts for a week (on the run's Summary page).
4. On a version tag, a last job attaches them, with the files that
   electron-updater reads (`latest*.yml` and the `.blockmap` files) and
   `SHA256SUMS.txt`, the checksums of them all, to a
   **draft** GitHub Release. A draft is visible only to the repository's
   collaborators and to no updater, until a maintainer publishes it.

## Making a release

1. Before the first public release, settle the names that cannot change
   afterwards (see [Updates](#updates)).
2. In a pull request, set `version` in `package.json` (for example `1.0.0`)
   and move the "Unreleased" entries of `CHANGELOG.md` under the new
   version. Merge it.
3. Tag the merge commit and push the tag:

   ```bash
   git tag -a v1.0.0 -m "Botticelli 1.0.0"
   ```

   ```bash
   git push origin v1.0.0
   ```

   The workflow refuses a tag that does not match `package.json`. On tags it
   also refuses an ffmpeg binary without a checksum in
   `scripts/voice-tools.json`.

4. When the workflow has finished, open the draft under **Releases**. Install
   at least one of the installers, sign in, open **Settings → Set up
   Botticelli**, download the speech recognition model and try voice input.
   Edit the notes GitHub generated.
5. Publish the draft. Installed copies of Botticelli find it the next time
   they check for updates.

If a build fails, fix it, then delete the draft and the tag (`git push
--delete origin v1.0.0` and `git tag -d v1.0.0`) and tag again. Running the
workflow again on the same tag replaces the files of a draft; it never
changes a published release.

## Signing

Signing is optional. Without it the workflow still builds every installer,
and people see a warning the first time they open Botticelli
([Installing](installing.md#opening-botticelli-for-the-first-time) says what
to do). The credentials are **repository secrets**
(Settings → Secrets and variables → Actions); pull requests from forks never
receive them.

### macOS

| Secret                        | What it is                                                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MAC_CSC_LINK`                | The "Developer ID Application" certificate and its private key, exported from Keychain Access as a `.p12` file, in base64 (`base64 -i certificate.p12`) |
| `MAC_CSC_KEY_PASSWORD`        | The password of that `.p12` file                                                                                                                        |
| `APPLE_ID`                    | The Apple ID of a member of the Apple Developer team, for notarization                                                                                  |
| `APPLE_APP_SPECIFIC_PASSWORD` | An app-specific password of that Apple ID (account.apple.com → Sign-In and Security)                                                                    |
| `APPLE_TEAM_ID`               | The team's ten-character ID                                                                                                                             |

These need a membership of the Apple Developer Program. With the first two,
the build is signed with the Developer ID and the hardened runtime; with all
five, it is also notarized, and macOS opens it after only its usual question
about apps downloaded from the internet.

Without them, `scripts/after-sign.cjs` signs the app _ad hoc_. An ad hoc
signature is valid but anonymous: Apple silicon Macs run the app, and
Gatekeeper asks people to confirm that they want to open it instead of
calling it damaged.

### Windows

| Secret                 | What it is                                             |
| ---------------------- | ------------------------------------------------------ |
| `WIN_CSC_LINK`         | A code-signing certificate as a `.pfx` file, in base64 |
| `WIN_CSC_KEY_PASSWORD` | Its password                                           |

Certificates issued since June 2023 live on hardware tokens or in cloud
services and cannot be exported as `.pfx` files. For those (for example
Azure Trusted Signing), the workflow needs a newer electron-builder, which
supports them (`azureSignOptions`), or a custom signing script: a change to
make when a certificate is available. Unsigned installers work; Windows SmartScreen asks people to
confirm.

### Linux

AppImages and `.deb` packages are not signed.

## Updates

Botticelli uses [electron-updater](https://www.electron.build/auto-update),
which reads the published (not draft, not pre-release) GitHub Releases of
`juancarlosfarah/botticelli`: the `publish` section of
`electron-builder.yml` is written into each installed copy.

When Botticelli starts, and unless the researcher turned it off on the setup
page, it asks GitHub for the latest release. If there is a newer version, a
notice appears on the researcher's home page, never on a participant's
screen, and nothing is downloaded until the researcher chooses.

| This copy                         | What "Download" does                                       |
| --------------------------------- | ---------------------------------------------------------- |
| Windows                           | Downloads and installs the new version, on restart or quit |
| macOS, signed with a Developer ID | The same (Squirrel.Mac requires the signature)             |
| macOS, unsigned                   | Opens the release page, to download the new `.dmg`         |
| Linux AppImage                    | Downloads and replaces the AppImage                        |
| Linux `.deb`                      | Opens the release page, to download the new `.deb`         |
| Development (`yarn dev`)          | Nothing: there are no updates                              |

Signed macOS builds are marked by the workflow
(`botticelliBuild.macSigned` in the packaged `package.json`), which is how
the app knows.

Updates rely on some things staying the same from one version to the next.
Never change them:

- `appId` in `electron-builder.yml`, `io.github.juancarlosfarah.botticelli`,
  which `src/main/identity.ts` gives Windows too: the Windows installer
  finds the installed copy by it, and macOS accepts an update only for the
  same bundle identifier;
- `productName` in `package.json`, `Botticelli`: the name people see, of
  the app and its shortcuts, and the name Electron gives the data folder, the
  logs folder and the macOS keychain item that holds the password to the API
  keys. A new name, on Linux even a change of case, leaves the earlier data
  and keys behind;
- `name` in `package.json`, `botticelli`: the installers are named after
  it, and so is the install folder on Windows;
- the macOS signing identity, once builds are signed.

The icon can change in any release. It is drawn in `build/icon.svg`, and
`npx electron scripts/render-icons.cjs` draws the PNG files from it:
`build/icon.png`, from which electron-builder makes the installers' icons,
`resources/icon.png`, the window's icon on Linux, and the site's
`site/assets/icon.png`.

## Voice input

Voice input needs two programs and a model, all checked against checksums in
[`scripts/voice-tools.json`](../scripts/voice-tools.json):

- **ffmpeg** 6.0, from the [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static)
  package (release b6.0), which downloads the binary for the platform during
  `yarn install`. `scripts/prepare-voice-tools.mjs` checks its SHA-256
  checksum and copies it, with its licence, into `resources/`.
  `node scripts/prepare-voice-tools.mjs --record` prints the checksum of a
  new binary.
- **whisper.cpp**'s `whisper-cli`, built by `scripts/build-whisper.sh` from a
  fixed commit: for all processors of its kind (on Intel and AMD, those with
  AVX2) rather than for the build machine's own, without OpenMP, and with no
  C++ runtime to install. On Apple silicon it uses Metal.
- **The Whisper "base" model** (148 MB, multilingual) is not in the
  installers: researchers download it from the setup page. The address
  names a fixed revision, and the app checks the size and SHA-256 checksum.

To try voice input in development, build whisper.cpp with
`scripts/build-whisper.sh <checkout> <arch>` (it needs CMake) and run
`node scripts/prepare-voice-tools.mjs --whisper <path to whisper-cli>`.

The programs set these limits on voice input (the rest of Botticelli runs
without them):

- macOS 13.3 or later, as for whisper.cpp's own Apple builds;
- on Intel and AMD processors, AVX2 (from about 2013 on Intel, 2015 on AMD);
- on Linux, the C library of Ubuntu 22.04 or later, where the program is
  built.

FFmpeg's builds include GPL-licensed components. The installers carry
FFmpeg's licence and build information, and a link to its source code, in
`resources/licenses/` (in the app's resources folder once installed).

## Archiving releases on Zenodo

This is a plan: each step needs a maintainer with access to the repository
and to Zenodo.

1. **Enable the integration first.** Sign in to [Zenodo](https://zenodo.org)
   with GitHub and switch the repository on under _GitHub_ in Zenodo's
   settings. Zenodo archives only releases published after that, and gives
   each one a DOI, plus one concept DOI for all versions.
2. **Archive the version of the study first,** so that it comes first among
   the versions. Tag the commit that ran the study's interviews
   (`3225592`) as `farah2026capturing` and publish a release of that tag,
   without installers. (The build workflow runs only for `v*` tags.)
   Zenodo reads the record's metadata from `.zenodo.json` or
   `CITATION.cff` _in the tagged commit_, and `3225592` has neither. Either
   edit the record on Zenodo after it is created (authors, title, licence,
   and a link to the article), or tag instead a commit on top of `3225592`
   that adds only those files, so that the code is identical
   (`git diff 3225592 farah2026capturing` shows only them). Title the record
   after the article, like its analysis code and data: _Botticelli: the
   conversational agent used in "[the article's title]"_. Write the title in
   once the article is published: during the double-anonymized review, it
   should not appear here next to its authors' names.
3. **Then the first public release,** `v1.0.0`, as described above. Zenodo
   reads the record's metadata from `.zenodo.json` and ignores
   `CITATION.cff` when both exist, so keep their authors, description and
   licence the same.
4. Put the DOIs in `CITATION.cff`, the README, the site's _How to cite_
   (`site/index.html`, which cites a commit until then) and the article.

A Zenodo record names its authors. While the article is under
double-anonymized review, publishing the records, or linking to them, can
reveal who wrote it: time these steps accordingly.
