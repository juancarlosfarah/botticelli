# Security policy

## Reporting a vulnerability

Please report security problems privately, through
[GitHub's private vulnerability reporting](https://github.com/juancarlosfarah/botticelli/security/advisories/new),
not in a public issue. Describe the problem, the version or commit, and how
to reproduce it. Do not include real participant data or working API keys.

We will reply as soon as we can, and credit you in the release notes unless
you prefer otherwise.

## Supported versions

Fixes go into the next release. Use the latest release: installed copies
check for it when they start (unless that is turned off on the setup page).

## How Botticelli handles data

Botticelli is a desktop application. It has no server, and it stores
everything on the researcher's computer:

- The database and the recordings, which hold participants' data, are stored
  without encryption in the app's data folder
  ([where](docs/installing.md#where-your-data-is)). Protect them as your data
  management plan requires, for example with disk encryption and separate
  user accounts.
- API keys are encrypted with the operating system's secure storage (Electron
  `safeStorage`) and sent only to their provider. On Linux without a keyring,
  Botticelli refuses to save keys rather than store them with a known key.
- Exports never contain API keys. They contain participants' conversations
  only if you ask for them.
- The logs do not contain API keys or transcripts.

Botticelli connects to:

- the language model providers you configure, to generate questions;
- GitHub, to check for updates, unless you turn this off;
- Hugging Face, once, if you download the speech recognition model.

Recordings are transcribed on the computer and are not sent anywhere.

## Earlier versions

Before the first numbered release, Botticelli stored the API key entered in
Settings in plain text, in its database and the renderer's saved state, and
could write it to the logs. Builds made from source with a `.env` file
contain the key from that file. If you used such a version, revoke the key.
Upgrading deletes the stored copies.
