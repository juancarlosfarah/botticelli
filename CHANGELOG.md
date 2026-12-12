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

### Changed

- API keys are encrypted with the operating system's secure storage and kept
  out of the database, exports and logs (#54).
- Messages have millisecond timestamps, and key presses store their time
  origin (#53).
- Forms use the names of the QuIET model: Interviewer prompt, Exchange prompt,
  Trigger (#53).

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

### Removed

- The `MAIN_VITE_OPENAI_API_KEY` and `MAIN_VITE_OPENAI_ORG_ID` build
  variables, which were compiled into the app (#54).
- The API key, provider and model settings stored in plain text (#54).

### Security

- Earlier versions stored the API key entered in Settings in plain text, in
  the database and the renderer's saved state, and could write it to the
  logs; builds made with a `.env` file contain the key from that file. Revoke
  any key used with them. Upgrading deletes the stored copies (#54).
- Message contents, transcripts and the main process's replies to the
  interface are no longer written to the logs (#53, #54, #57).

## Before 1.0.0

Botticelli has been developed since 2023 without numbered releases; the
version in `package.json` was 0.1.0. The interviews of the case study were
conducted from June to August 2024 with commit `3225592`, which is to be
archived as `cipher-study-2024` ([paper-parity.md](docs/paper-parity.md)
compares it with the article).
