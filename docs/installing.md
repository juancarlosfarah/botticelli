# Installing Botticelli

## Download

Installers for each version are attached to the
[releases on GitHub](https://github.com/juancarlosfarah/botticelli/releases).
Under **Assets** of the latest release, download the file for your computer:

| Your computer                        | File                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Mac with Apple silicon (M1 or later) | `botticelli-<version>-mac-arm64.dmg`                                                                          |
| Mac with an Intel processor          | `botticelli-<version>-mac-x64.dmg`                                                                            |
| Windows 10 or 11, 64-bit             | `botticelli-<version>-win-x64-setup.exe`                                                                      |
| Linux, 64-bit                        | `botticelli-<version>-linux-x86_64.AppImage`, or `botticelli-<version>-linux-amd64.deb` for Debian and Ubuntu |

(Under Apple menu → About This Mac, a Mac with Apple silicon shows "Chip";
an Intel Mac shows "Processor".)

The `.zip`, `.blockmap` and `.yml` files are for updates: you do not need
them.

To check that a download is intact, also download `SHA256SUMS.txt` from the
same release into the same folder. On macOS or Linux, run this in that
folder; each file you downloaded should be reported as `OK`:

```bash
shasum -a 256 -c SHA256SUMS.txt --ignore-missing
```

On Windows, run `certutil -hashfile` followed by the installer's name, and
compare the result with the installer's line in `SHA256SUMS.txt`.

Botticelli runs on macOS 13 (Ventura) or later, Windows 10 or later, and recent
64-bit Linux distributions. Voice input needs a bit more: macOS 13.3 or
later, and on Intel or AMD processors one with AVX2 (most from 2013 or
later); on Linux, Ubuntu 22.04 or later, or a distribution of the same age.

## Opening Botticelli for the first time

Unless a release says that its installers are signed, your system warns you
the first time you open Botticelli, because it does not know who made it.

**macOS.** Open the `.dmg` and drag Botticelli into Applications. Open it
from Applications; macOS says it cannot verify the app.

- macOS 15 (Sequoia) or later: click **Done**, open **System Settings →
  Privacy & Security**, scroll to _Security_, click **Open Anyway** next to
  the message about botticelli, and confirm.
- macOS 14 or earlier: Control-click Botticelli in Applications, choose
  **Open**, then **Open** again.

You do this once; afterwards Botticelli opens normally. If macOS still
refuses, for example saying that the app is damaged, remove the quarantine
flag in Terminal, then open it again:

```bash
xattr -dr com.apple.quarantine /Applications/botticelli.app
```

Botticelli also asks to use the microphone, which it needs only for voice
input.

Botticelli encrypts API keys with a password that it keeps in your keychain,
under "botticelli Safe Storage". If another copy of Botticelli made that item,
macOS asks whether this one may use it. Unless a release says that it is
signed, each update counts as another copy, so macOS asks again on the first
start after an update. Enter your login password and click **Always Allow**.
Botticelli does not respond until you answer. If you click **Deny**, it can
neither save keys nor use the ones it saved.

**Windows.** Run the setup program. If SmartScreen says "Windows protected
your PC", click **More info**, then **Run anyway**. Botticelli installs for
your account and adds a shortcut to the desktop.

**Linux.** Make the AppImage executable and run it:

```bash
chmod +x botticelli-*-linux-x86_64.AppImage
```

```bash
./botticelli-*-linux-x86_64.AppImage
```

AppImages need FUSE 2 (on Ubuntu 22.04, `sudo apt install libfuse2`; on
24.04, `libfuse2t64`). On Debian and Ubuntu you can install the `.deb`
instead, which is also the fix if the AppImage stops with an error about its
sandbox:

```bash
sudo apt install ./botticelli-*-linux-amd64.deb
```

Saving API keys on Linux needs a desktop keyring, such as GNOME Keyring or
KWallet.

## Setting up

Log in with your e-mail address. There is no password: the address keeps
each researcher's experiments apart on this computer, and Botticelli does not
send it over the network. Botticelli then opens **Set up Botticelli**, which
you can reopen from **Settings**:

1. **A language model.** Choose a provider (OpenAI, Anthropic, Google Gemini
   or an OpenAI-compatible server) and paste an API key. The key is
   encrypted with your system's secure storage and sent only to that
   provider.
2. **Voice input (optional).** Participants can speak instead of typing.
   Recordings are transcribed on this computer, with the Whisper speech
   recognition model, which you download here once (148 MB).
3. **Updates.** Whether Botticelli checks GitHub for a new version when it
   starts.

## Updates

When there is a new version, a notice appears on your home page; participants
never see it. Nothing is downloaded until you click.

- On Windows, and with an AppImage on Linux, Botticelli downloads the new
  version and installs it when you restart.
- On macOS, unless the release is signed, and with a `.deb` on Linux, the
  button opens the release page: download and install the new version as
  you did the first.

Your experiments and data stay where they are.

## Where your data is

Botticelli keeps its database, the participants' recordings, your API keys
(encrypted), the speech recognition model and its preferences in one folder:

| System  | Folder                                     |
| ------- | ------------------------------------------ |
| macOS   | `~/Library/Application Support/botticelli` |
| Windows | `%APPDATA%\botticelli`                     |
| Linux   | `~/.config/botticelli`                     |

Its logs are in `~/Library/Logs/botticelli` on macOS, and in a `logs`
folder inside the folder above on Windows and Linux. Botticelli does not
write API keys or transcripts to its logs.

The database and the recordings hold your participants' data: keep the
computer's disk encrypted, back the folder up as your data management plan
requires, and delete what you no longer need. Uninstalling Botticelli does
not delete this folder.

## Computers without internet access

Interviews need the language model provider, so the computer needs access to
it, or to an OpenAI-compatible server on your network.

To use voice input on a computer that cannot download the speech
recognition model, copy `ggml-base.bin`, from the address in
[`scripts/voice-tools.json`](../scripts/voice-tools.json), into a `models`
folder inside the data folder above. Check its SHA-256 checksum against the
same file first.
