# Changelog

Notable changes to Botticelli. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and version numbers
follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

Planned as 1.0.0, the first public release.

### Added

- The five optional prompt layers of the QuIET model, sent in a fixed order
  (Interviewer, Experiment, Participant, Interaction, Exchange) with empty
  layers skipped, and an Experiment prompt and a Participant prompt for the
  two new layers (#53).
- Triggers on elapsed time, besides the number of participant replies and a
  model's judgement of a criterion (#53).
- A record with every generated question: the provider, the model, the
  parameters sent, the prompt layers and the messages it saw (#53, #54).
- Language models from OpenAI, Anthropic, Google Gemini or any
  OpenAI-compatible server, chosen for each Interviewer and Evaluator (#54).
- Experiments saved as one JSON file and created again from it, optionally
  with the participants' conversations and keystroke timings, and a JSON
  Schema for the format (#55).
- The configuration of the case study, built in: Experiments → Load
  case-study example (#55).
- Adding participants to an existing Experiment (#55).
- Installers for macOS (Apple silicon and Intel), Windows and Linux, built by
  GitHub Actions, that include ffmpeg and whisper.cpp for voice input (#57).
- A setup page on first use, which downloads the speech recognition model,
  and update checks against GitHub Releases (#57).
- Copyright notices that name the authors: two SPDX lines at the top of every
  source file, which a test checks, and a copyright line in the README and the
  installers (#61).

### Changed

- API keys are encrypted with the operating system's secure storage and kept
  out of the database, exports and logs (#54).
- Messages have millisecond timestamps, and key presses store their time
  origin (#53).
- Forms use the names of the QuIET model: Interviewer prompt, Exchange prompt,
  Trigger (#53).
- The app is called Botticelli, with the identifier
  `io.github.juancarlosfarah.botticelli` and an icon of its own: it had
  Electron's, and Help → Learn More opened Electron's site. Its data folder
  takes the new name, which on Linux is a new folder: `~/.config/Botticelli`.
  On macOS, enter API keys again: the keychain item that holds their password
  is now "Botticelli Safe Storage".
- Botticelli runs on Electron 45, from 25, which has had no fixes since
  December 2023. It now needs macOS 13 (Ventura) or later; Windows 10 and 11
  and 64-bit Linux are as before.
- "Delete" in a list asks first: the question names the entry and, for an
  Interaction or an Exchange, the participant, and says what is deleted with
  it. Before, one click deleted an Experiment with all its interviews and
  recordings, for good.

### Fixed

- Replies after a Trigger fired no longer change when the Exchange was
  completed: the first firing is recorded once, with its kind (#53).
- `Exchange.dismissedAt` holds the time of dismissal, not of the last update
  (#53).
- Key presses are no longer lost (the Enter that sends a message) or stored
  again with the next message (after the Send button) (#53).
- Loading key presses no longer throws an error (#55).
- Voice input works in installed copies: the programs and the model were
  missing (#57).
- A failed transcription is no longer saved as the participant's message
  (#57).
- In a small window, the participants table of an Experiment no longer
  shrinks to its header, which hid the links to start an Interaction (#63).
- Participants are told when their recording cannot be turned into text or
  sent, or when the microphone cannot be used: before, they saw no answer.
  The recording stays, to be sent again.
- Two requests made in the same millisecond, such as two messages saved at
  once, each get their own reply: before, both took the first.
- The forms that create an Exchange template, an Experiment, a Simulation or
  a Trigger load the researcher's agents: they showed only the agents loaded
  at sign-in.
- If a language model fails, the participant is told and can ask again:
  before, an empty message appeared. A reply that cannot be stored stays in
  the text box: before, it vanished.
- If an evaluator fails, the participant still gets the next question.
- An evaluator can answer in French, too: before, "Oui" counted as a no.
- A question that comes after "Done", or after the page was loaded again,
  shows in its own Exchange.
- Requests to a provider are repeated if an answer breaks off.
- A question, and the end of an interview, show once they are stored: before,
  a crash at that moment could lose them.
- The app finishes what it is storing before it ends: before, it crashed if it
  was quit at such a moment, and on Windows saved API keys could get lost.
- What is stored after the disk was full stays: before, it could all be lost
  when the app was quit, although it was on the screen.
- The reply limit of an Exchange completes it, also without a Trigger, and
  shows the message that was written for this moment.
- An Exchange without an Interviewer asks no model: before, OpenAI's default
  model answered. Its cue no longer counts as a reply.
- An Interaction without Exchanges, and an Exchange without a closing
  message, no longer leave the participant without a way on.
- Enter no longer sends a reply while an input method, such as the ones for
  Japanese or Chinese, needs it to confirm a word.
- Key presses have the right time after the computer has slept: before, they
  were too early by as long as the sleep. Exports keep the decimals.
- A link without a web address in a message no longer leaves the interview.
- After an Exchange that was left out or deleted, an interview goes on with
  the next one: before, it was stuck.
- A double click no longer changes when an Interaction or an Exchange began
  or ended.
- The list of Exchanges shows their messages and participants.
- Saving a change to an Exchange template no longer tries to make a new one as
  well.
- If something cannot be loaded or stored, the page says so: before, it could
  seem to load for ever.
- Pages, lists and questions no longer get slower with each participant of an
  Experiment: before, with those of a whole study, its page could not open.
- Something that is still in use cannot be deleted, and the list says so. A
  Trigger could be deleted while an Exchange was waiting for it, and a
  participant while they took part in an Experiment without Interactions.
- Forms offer everything there is right after a start, and keep what is typed
  while the stored values are loading.
- Forms say why something was not saved, ask for a name, and refuse a
  parameter that is out of its range: before, a temperature of 2.1 was dropped
  without a word. A double click on "Save" stores one entry.
- A Trigger needs instructions: before, an Experiment with one that had none
  was exported as a file that could not be imported.
- An Experiment, a Simulation or an Interaction template is stored as a whole,
  or not at all.
- Simulations copy the input type and the time limit of each Exchange.
- "Edit" in the list of Interactions opens its form.
- Lists sort names without regard to capital letters.
- What a version without accounts had stored is listed again after an
  upgrade: before, all of it seemed to be gone.
- If the database cannot be opened, the app says why and ends: before, it ran
  without a window.
- On Windows and Linux, starting the app twice shows the window that is open:
  before, two copies wrote to the same database.
- If the page crashes, it is loaded again, and an interview goes on where it
  was.
- Experiment files with a byte order mark, as some editors on Windows write
  them, can be imported.
- "Done" at the end of the set-up leads home: before, to an empty page.
- Each recording is stored with the reply that it belongs to, and with its
  text: before, one that had not been sent went with a later reply.
- A recording is no longer lost if it is made while another one is being sent,
  or if the microphone is unplugged.
- Participants are told when their recording cannot be stored.
- The download of the model for voice input stops if the disk is full: before,
  it never ended.
- The whole interface is in French, too: about two thirds of the texts existed
  in English only.
- The language that a researcher chooses stays, in the menu, on every page and
  after a restart: before, the interface was in English again after each
  interview. Only languages that the interface has can be chosen.
- If settings cannot be saved, the page says why.
- On a Mac, File → Close closes the window: the entry was called "Quit".
- The window is called Botticelli: it was called Electron.
- If what a page shows cannot be read, the page says so: before, a list that
  could not be read looked empty.
- After one of a participant's Interactions is deleted, the others stay under
  their own headings in the table of an Experiment or a Simulation: before,
  each of them moved under the heading of another one.
- Whoever opens another page while a form is being saved stays there: before,
  the form led them away again.
- If a saved API key cannot be removed, the page says why: before, the reason
  disappeared at once.
- The page of an Exchange shows everything that can complete it: before, only
  the first of its criteria, and neither a time limit nor that a rating needs
  one reply.
- The list of Exchanges no longer offers "Edit", which did nothing.
- On a Mac, a window that is closed right after the start stays closed: before,
  it came back after three seconds.
- If the messages cannot be loaded, or "Start" or "Done" fails, participants
  are told, and can try again: before, nothing happened. What the provider said
  is folded away, for the person running the study.
- After a failure, "Try again" asks for no second question if the first one was
  stored.
- An Exchange is deleted completely, or not at all: before, its interview could
  go on without it although it was still there.
- All files of a recording are deleted, also if one of them cannot be, or if
  the app is quit meanwhile. Versions since June 2025 had kept a copy that
  nothing deleted.
- While a recording is running, a reply by voice waits for it: before, it could
  be sent without it, and the recording was lost if no other reply was
  possible.
- The set-up page says how the download of the model for voice input ended,
  also to those who had left it meanwhile. A download that gets nothing for a
  minute ends, and a model file that is cut short counts as missing.
- The interviews of a whole study are deleted in a second, from 40, and
  exported with their key presses many times faster.
- An interview can be deleted even if an earlier version had linked a recording
  of another one to it.
- A language that is chosen on the login page is that of whoever signs in next
  without one of their own: before, it replaced that of the researcher who was
  there last.
- What the app says when a key, a model, a file or a download could not be used
  is in French, too, and so are the types of input. Two French texts said
  something else than the English ones.
- The window is no longer empty for good after the page has crashed twice in a
  row: starting the app again loads it.
- If the app cannot write to the folder of its data, it says so instead of
  ending without a word.
- The menu has nothing any more that does nothing: "Zoom" exists on a Mac only.
  The shortcuts for a larger and a smaller page work. Loading the page again
  has no shortcut in installed copies, because it ends at the login page.
- On Linux, an AppImage starts again after an update, also if the version that
  it replaces takes long to end.

### Removed

- The `MAIN_VITE_OPENAI_API_KEY` and `MAIN_VITE_OPENAI_ORG_ID` build
  variables, which were compiled into the app (#54).
- The API key, provider and model settings stored in plain text (#54).
- i18next-electron-fs-backend and i18next-fs-backend: the menu's
  translations are bundled with the app (#59).
- The form "New Interaction": it took Exchanges, with their replies, out of
  interviews that had been held. Interactions are made when a participant is
  added to an Experiment.

### Security

- Earlier versions stored the API key entered in Settings in plain text, in
  the database and the renderer's saved state, and could write it to the
  logs; builds made with a `.env` file contain the key from that file. Revoke
  any key used with them. Upgrading deletes the stored copies (#54).
- Message contents, transcripts, participants' names and descriptions, and
  the main process's replies to the interface are no longer written to the
  logs, and an installed copy writes no debug lines to its log file (#53,
  #54, #57, #59, #62).
- The interface runs in Chromium's sandbox and can use only the app's own
  messages to the main process, which answers the app's page only (#59).
- The main process no longer reads or writes any file that the interface
  names, and recording and message ids can no longer reach files outside the
  recordings folder (#59).
- The window stays on the app's page and opens no other window: https links
  open in the browser, and other links are refused. Only the microphone is
  granted, and only to the app's page (#59).
- electron-builder 26.18.1, from 24.6.3, whose Windows installer could run a
  program placed next to it (GHSA-r4pf-3v7r-hh55) (#59).
- The installed app can't be run as plain Node.js: its Electron fuses turn
  off `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` and `--inspect`, through which
  another program could use the app's access to the microphone and its
  keychain item.
- What is deleted is erased from the database file: before, the text of
  deleted interviews stayed in it until the space was needed. When this
  version opens a database for the first time, it writes it anew once, which
  erases what earlier versions had deleted.
- The microphone goes off when a participant leaves in the middle of a
  recording: before, it stayed on until the page was loaded again.
- Recordings of participants, and the text files with what was understood, are
  deleted with their interview: before, they stayed on the disk.

## Before 1.0.0

Botticelli has been developed since 2023 without numbered releases; the
version in `package.json` was 0.1.0. The interviews of the case study were
conducted from June to August 2024 with commit `3225592`, which is to be
archived as `farah2026capturing` ([paper-parity.md](docs/paper-parity.md)
compares it with the article).
