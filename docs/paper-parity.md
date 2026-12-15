# Botticelli and the QuIET article: parity checklist

The article that introduces the QuIET model (Question, Interaction, Exchange, Trigger) presents
Botticelli as its reference implementation and describes a case study run with it. This page checks
each statement the article makes about the model, the software and the case study against the code.
Section, figure and table numbers refer to the submitted manuscript.

## Versions compared

- **Study**: commit [`3225592`][s-tree] (July 2024), the code with which the case study's
  interviews were run, from June to August 2024. The prompt composition, the call to the model and
  the Trigger logic did not change between the start of data collection and the next commit,
  [`4079707`][s-next] (October 2024), which moved to a later GPT-4o snapshot. The two commits made
  while data were being collected added experimenter-facing features only: setting an Interaction's
  current Exchange by hand ([`4404037`][s-manual]) and ordering Experiments by name (`3225592`).
  Proposed archive tag: `farah2026capturing` (see [paper-revision-notes.md](paper-revision-notes.md)).
- **`main`**: commit [`9b33268`][m-tree], the starting point of this work.
- **Now**: `main` once pull requests #53 (QuIET prompt layers and Triggers), #54 (language models)
  and #55 (experiment files) are merged. Links without a commit point to files in this repository;
  their line numbers are those of this document's commit.

## Status

- **Matches**: the code does what the article says.
- **Added**: `main` fell short of the article; the pull request named implements the statement, with
  tests.
- **Revise text**: the study version differs from what the article says about the case study. The
  code is left as it was, and [paper-revision-notes.md](paper-revision-notes.md) proposes text (R1,
  R2, …).
- **Needs JCF**: a decision outside the code.

## Summary

| #   | The article says                                                                                                                                                    | Study                          | Now                    | Status                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ---------------------- | ---------------------- |
| M1  | Seven components: Question, Interaction, Exchange, Trigger, Interviewer, Participant, Experiment (§3.2)                                                             | yes                            | yes                    | Matches                |
| M2  | Questions are the only component the language model generates; cues are fixed (§3.2, Fig. 1)                                                                        | yes                            | yes                    | Matches                |
| M3  | Exchanges can be open-ended, topic-specific or single-response rating items (§3.2)                                                                                  | yes                            | yes                    | Matches                |
| M4  | A Trigger can fire on a count of replies, the time elapsed, or a model's judgement of a criterion (§3.2)                                                            | count, criterion               | all three              | Added (#53)            |
| M5  | After each turn the Trigger decides whether the conversation can move on (§3.2, Fig. 1)                                                                             | yes                            | yes                    | Matches                |
| M6  | Up to five prompt layers, all optional, sent in the fixed order Interviewer, Experiment, Participant, Interaction, Exchange; omitted layers skipped (§3.3, Table 1) | three layers                   | five                   | Added (#53)            |
| M7  | The layers are prepended to the conversation history at each call (§3.3, Fig. 1)                                                                                    | history of the active Exchange | same                   | Matches; R1            |
| M8  | An Interviewer prompt, reusable across studies (§3.2)                                                                                                               | yes                            | yes                    | Matches; R6            |
| M9  | A Participant prompt; without it the Participant is anonymous (§3.2)                                                                                                | no                             | yes                    | Added (#53)            |
| M10 | An Experiment prompt describing the experimental setting (§3.2)                                                                                                     | no                             | yes                    | Added (#53)            |
| M11 | The configuration is identical across participants, except the Participant prompt (§3.1)                                                                            | yes                            | yes                    | Matches                |
| M12 | The conversation and the configuration that produced it are recorded automatically (§3.1)                                                                           | partly                         | yes                    | Added (#53)            |
| M13 | The configuration travels with the data the Experiment produces (§3.2)                                                                                              | same database                  | one file               | Added (#55)            |
| I1  | Open-source (§3.4)                                                                                                                                                  | no licence file                | no licence file        | Needs JCF              |
| I2  | An Electron desktop application (§3.4)                                                                                                                              | yes                            | yes                    | Matches                |
| I3  | The experimenter defines every component and prompt layer in the app (§3.4)                                                                                         | three layers                   | all                    | Added (#53)            |
| I4  | Templates from which each session's instances are created (§3.4)                                                                                                    | yes                            | yes                    | Matches                |
| I5  | A text chat with Markdown formatting (§3.4)                                                                                                                         | yes                            | yes                    | Matches                |
| I6  | Every message is logged with a timestamp (§3.4)                                                                                                                     | to the second                  | to the millisecond     | Matches                |
| I7  | Participants' keystroke timing is logged (§3.4)                                                                                                                     | yes, with gaps                 | yes                    | Matches (fixed in #53) |
| I8  | Agnostic to the language model (§3.4)                                                                                                                               | OpenAI only                    | four kinds of provider | Added (#54); R7        |
| I9  | Agnostic to the study domain (§3.4)                                                                                                                                 | yes                            | yes                    | Matches                |
| C1  | Three Interactions: familiarization, then one interview after each condition (§5.1)                                                                                 | yes                            | example                | Matches                |
| C2  | The two interviews in counterbalanced order (§5.1)                                                                                                                  | yes                            | example                | Matches                |
| C3  | Both interviews have the same structure and prompts (§5.1)                                                                                                          | yes                            | example                | Matches                |
| C4  | Nine Exchanges in a fixed order (§5.1, Fig. 2)                                                                                                                      | yes                            | example                | Matches                |
| C5  | Triggers after 6, 4 and 1 participant replies (§5.1, Fig. 2, S2)                                                                                                    | yes                            | example                | Matches                |
| C6  | Participants could keep answering after the Trigger fired (§5.1)                                                                                                    | yes                            | yes                    | Matches                |
| C7  | One numerical response per Likert Exchange (§5.1)                                                                                                                   | yes                            | yes                    | Matches                |
| C8  | `gpt-4o-2024-05-13` with the API's default parameters (§5.1, §7.5)                                                                                                  | yes                            | example                | Matches                |
| C9  | Interviewer, Interaction and Exchange prompts configured; Experiment and Participant prompts left empty (§5.1, Fig. 2, S2)                                          | the two layers did not exist   | —                      | Revise text (R2)       |
| C10 | The prompts and cues printed in Supplementary S2 are verbatim (§5.1, S2)                                                                                            | yes                            | example                | Matches                |
| C11 | The Likert Exchange prompt in S2 (S2)                                                                                                                               | never sent                     | never sent             | Revise text (R3)       |
| C12 | The Likert cue in S2 ends with a full stop (S2)                                                                                                                     | ends with "?"                  | example                | Revise text (R4)       |
| C13 | Familiarization: two open-ended Exchanges and a practice rating (§5.3)                                                                                              | yes                            | example                | Matches; R5            |
| C14 | Each reply counts toward the Trigger; the layers come before the history, the Exchange prompt last (Fig. 2)                                                         | yes                            | yes                    | Matches                |
| C15 | The Exchange prompt is presented after the Interaction prompt (§6.1)                                                                                                | yes                            | yes                    | Matches                |

In all, 37 statements: 25 match (two with a precision of the text proposed, R1 and R6), 8 were added in
#53 to #55, 3 call for a change of text (R2 to R4) and 1 needs a decision.

"Example" in the Now column means that the configuration is in
[`examples/riph-case-study.botticelli.json`](../examples/riph-case-study.botticelli.json), which the
app loads with **Experiments → Load case-study example**.

## The QuIET model (§3)

**M1. Seven components. Matches.** Each is an entity in both versions ([study][s-entities],
[now](../src/main/entity)): `Experiment`; `InteractionTemplate` and `Interaction`; `ExchangeTemplate`
and `Exchange`; `Trigger`; the Interviewer, an `ArtificialAssistant` agent; the Participant, a
`HumanParticipant` or `ArtificialParticipant` agent; and the Question, a `Message` sent by the
Interviewer. Since #53 the forms use the article's names ("Interviewer prompt", "Exchange prompt",
"After this many participant replies", …; [`PromptField.tsx:9-13`][n-prompt-fields]).

**M2. Questions are generated, cues are fixed. Matches.** A cue is copied from the Exchange template
and shown as written ([study][s-instantiate], [now][n-instantiate]). Questions are the Interviewer's
generated messages ([study][s-gen-layers], [now][n-generate]).

**M3. Kinds of Exchange. Matches.** An Exchange's input type is `text`, `voice` or `scale`
([study][s-inputtype]). `scale` is a single rating from 1 to 7 ([study][s-scale],
[now][n-scale]).

**M4. Trigger conditions. Added in #53.**

- Study and `main`: a count of participant replies (`softLimit`, [study][s-gen-replies]) and
  criteria judged by an Evaluator agent (`Trigger`, [study][s-gen-criteria]); no time condition.
- Now: all three. Count and time: [`triggers.ts:67`][n-triggers] and
  [`exchangeService.ts:56-73`][n-count-time]. The time condition is also checked while the
  participant is idle ([`MessagesPane.tsx:80-95`][n-idle-timer]). Criteria:
  [`exchangeService.ts:79-105`][n-criterion]. Tests: `src/shared/quiet/triggers.test.ts`,
  `src/main/quiet/exchangeService.test.ts`.

**M5. The Trigger after each turn. Matches.** After each participant reply the Exchange's Trigger is
checked, the Interviewer answers, and once the Trigger has fired the participant sees a message and a
**Done** button ([study][s-gen-turn], [now][n-turn]). In the study version the completion time was
overwritten at every later turn; since #53 the first firing is recorded once, with its condition
(`completedBy`; [`exchangeService.ts:43-53`][n-complete]).

**M6. Five prompt layers in a fixed order. Added in #53.**

- Study and `main`: three system messages, Interviewer, Interaction and Exchange, sent even when
  empty ([study][s-gen-layers], [`main`][m-gen-layers]). In the case study none was empty.
- Now: the order is fixed in [`promptLayers.ts:27`][n-layers-order], empty layers are skipped
  ([`:56`][n-layers-skip]) and the layers are prepended to the history ([`:71`][n-compose]); each
  layer's source is in [`conversation.ts:54-62`][n-layers-exchange]. Tests:
  `src/shared/quiet/promptLayers.test.ts`, `src/main/quiet/conversation.test.ts`.

**M7. The conversation history. Matches; text clarification proposed (R1).** In both versions the
history sent with the layers is the active Exchange's messages only: its cue, the participant's
replies and the Interviewer's Questions so far ([study][s-gen-history],
[now: `exchangeService.ts:32-37`][n-load-messages] and [`conversation.ts:102-115`][n-question-call]).
Earlier Exchanges of the Interaction are not sent. The article does not say so.

**M8. The Interviewer. Matches; optional clarification (R6).** The Interviewer is an agent whose
prompt can be reused in any Exchange ([study][s-agent-description]). Botticelli sets the Interviewer
per Exchange ([study][s-exchange-assistant]), whereas §3.2 attaches it to the Experiment. An
Experiment whose Exchanges all use the same Interviewer, as in the case study, is the article's
configuration.

**M9, M10. Participant and Experiment prompts. Added in #53.** The study version had neither
([study `Experiment`][s-experiment]: name, description, Interactions and participants). Now:
`Experiment.modelInstructions` ([`Experiment.ts:34`][n-experiment-prompt]) and
`Agent.modelInstructions` ([`Agent.ts:37`][n-participant-prompt]); a participant's internal
description is never sent to the model.

**M11. The same configuration for every participant. Matches.** An Experiment's Interaction
templates are copied into each participant's Interactions when they are added
([study][s-instantiate], [now][n-instantiate]). In the study, every participant's Interactions and
Exchanges matched their templates (checked on the study database by the dataset's build). Since
#55, an exported file records any instance that was edited after it was created (`changes`).

**M12. The conversation with the configuration that produced it. Added in #53.** In the study
version the conversation and the configuration were in the same database, but what was sent to the
model with each Question was not recorded, and the configuration could be edited afterwards. Since
#53 each Question stores the provider, the model requested and the model that answered, the
parameters, the prompt layers as sent and the IDs of the history messages
([`Message.ts:44`][n-generation], [`exchangeService.ts:112-150`][n-generate]); never a key.

**M13. Configuration that travels with the data. Added in #55.** An Experiment can be exported as one
JSON file with its full configuration and, optionally, the conversations and keystroke timings
([`ExperimentFileChannels.ts:166`][n-export]), and imported again ([`:247`][n-import]). The format
is documented in [experiment-file-format.md](experiment-file-format.md) with a JSON Schema. Tests:
`src/main/experimentFile/experimentFile.test.ts`, `src/shared/experimentFile/validate.test.ts`.

## The reference implementation (§3.4)

**I1. Open source. Needs JCF.** `package.json` declares `AGPL-3.0-only` and the README shows an
AGPL-3.0 badge, but the repository has no licence file, so the code is not yet open source in
practice. Adding `LICENSE` waits on JCF (and, if needed, the PI or EPFL's Technology Transfer
Office).

**I2. Electron. Matches.**

**I3. Every component and layer is set in the app. Added in #53** for the Experiment and Participant
prompts; the rest was already in the study version.

**I4. Templates. Matches.** See M11.

**I5. Markdown chat. Matches.** Chat messages are rendered as Markdown since
[`f92b494`][s-markdown-commit] (June 2024, before data collection; [study][s-markdown],
[now][n-markdown]).

**I6. Timestamps. Matches.** Every message has a creation time ([study][s-message-created]). The
study version stored it to the second; since #53 it is stored to the millisecond.

**I7. Keystroke timing. Matches; fixed in #53.** Both versions record each key press with the time
of the browser event. In the study version ([study][s-keys-text]):

- the time is relative to the loading of the page, whose time origin was not stored;
- the Enter key that sends a message is not recorded;
- a message sent with the **Send** button keeps its key presses in the buffer, so they are stored
  again with the next message ([study][s-keys-send]).

Since #53 the time origin is stored ([`KeyPressEvent.ts:18`][n-keys-origin]), the Enter key press is
kept and the buffer is cleared however the message is sent ([`TextInput.tsx:55-62`][n-keys-text]).
The dataset documents the study version's gaps.

**I8. Agnostic to the language model. Added in #54; text proposed (R7).** The study version called
OpenAI's API only, with the model fixed in the code and the API key compiled into the build
([study][s-env]); `main` was the same, with a later model ([`main`][m-env]). Now each Interviewer
and Evaluator has its own model from OpenAI, Anthropic, Google or any OpenAI-compatible server,
local ones included ([`providers.ts`][n-providers], [adapters][n-adapters]). Keys are encrypted with
Electron's `safeStorage` and never compiled in, exported or logged ([language-models.md](language-models.md)).
Tests: `src/main/llm/`, `src/shared/llm/providers.test.ts`, `src/main/credentials/CredentialStore.test.ts`,
`src/buildSecrets.test.ts`.

**I9. Agnostic to the study domain. Matches.** Neither version has code specific to the case study;
the case study is configuration only (the example file).

## The case study (§5, §6.1, Supplementary S2)

The configuration deployed in the study comes from the study database (extracted for the dataset,
without participant data). It is the example file, and every prompt and cue printed in
Supplementary S2 matches it word for word (21 comparisons), as do the reply counts.

**C1–C4. Interactions and Exchanges. Matches.** Three Interaction templates: _Robot Questionnaire
(Habituation)_ with three Exchanges, then _Robot Questionnaire (Synchronous)_ and _(Asynchronous)_,
which share the same nine Exchange templates and the same Interaction prompt. The study database has
two Experiments, one for each order of the two interviews (the article reports 15
asynchronous-first and 13 synchronous-first participants). The example holds the
synchronous-first order.

**C5. Triggers at 6, 4 and 1 replies. Matches.** `softLimit` is 6 for the open answer, 4 for each of
the four aspect-specific Exchanges and 1 for each Likert Exchange; the study used no criterion
Triggers. The count includes the reply to the cue ([study][s-gen-replies]).

**C6. Answering past the Trigger. Matches.** After the reply that fires the Trigger, the Interviewer
still asks a Question ([study][s-gen-turn]), and a message asks the participant whether they shared
everything they wanted to share: they can keep replying or click **Done**. In
34 of the 336 text Exchanges of the 28 participants, the participant replied more often than the
Trigger's count (from the dataset's documentation).

**C7. One rating per Likert Exchange. Matches.** A Likert Exchange shows seven radio buttons, from
"Not At All" to "Very Strongly" ([study][s-scale]); the main interviews' Likert Exchanges accept one
reply (`hardLimit` 1, [study][s-hardlimit]).

**C8. The model. Matches.** `gpt-4o-2024-05-13` from May to October 2024 ([study][s-env]), called with
the model name and the messages only, so every parameter took the API's default
([study][s-gen-layers]).

**C9. The Experiment and Participant prompts. Revise text (R2).** The article says these were left
empty. The study version had no such layers; it sent the Interviewer, Interaction and Exchange
prompts only ([study][s-gen-layers]). The effect is the one the article describes: participants were
anonymous to the Interviewer.

**C10. Verbatim prompts. Matches**, apart from C11 and C12.

**C11. The Likert Exchange prompt. Revise text (R3).** Submitting a rating completed the Exchange
without a call to the model ([study][s-scale-complete]), so the Likert Exchange prompt printed in S2
was configured but never sent. This is still the case: a rating only makes the app check the Trigger's count ([now][n-scale-check]).

**C12. The Likert cue. Revise text (R4).** As deployed, the Likert cue sets the statement in bold and
ends with a question mark, like the aspect-specific cues; S2 gives it with a full stop.

**C13. Familiarization. Matches; optional addition (R5).** Two open-ended Exchanges and a practice
rating, with Triggers after 3, 2 and 1 replies. The article gives no counts for them.

**C14, C15. Order of the layers. Matches.** The Exchange prompt is the last system message, after the
Interviewer and Interaction prompts, and the history follows ([study][s-gen-layers]).

## How this was checked

- The code of each version was read at the commits linked above.
- The deployed configuration was compared with Supplementary S2 by a script, and loaded into the app
  from the example file.
- The current version was run end to end in the built app against a local mock model (#54, #55),
  in addition to the unit tests named above.
- Figures about the study's data come from the dataset's build, which reads the study database. No
  participant data were read for this page.

[s-tree]: https://github.com/juancarlosfarah/botticelli/tree/32255924b87ae1008d2c5ffa0292b9183df7c6a1
[s-next]: https://github.com/juancarlosfarah/botticelli/commit/407970797371f0cc888e7ad591d5e07812945bab
[s-manual]: https://github.com/juancarlosfarah/botticelli/commit/440403770c37c79de675857570d1800acbd8ef88
[s-markdown-commit]: https://github.com/juancarlosfarah/botticelli/commit/f92b49489a727d6ff8f8de741697bcbd297b0f0f
[s-entities]: https://github.com/juancarlosfarah/botticelli/tree/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/entity
[s-gen-criteria]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/channels/response/GenerateResponseChannel.ts#L33-L89
[s-gen-layers]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/channels/response/GenerateResponseChannel.ts#L118-L136
[s-gen-history]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/channels/response/GenerateResponseChannel.ts#L189-L191
[s-gen-replies]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/channels/response/GenerateResponseChannel.ts#L193-L205
[s-gen-turn]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/channels/response/GenerateResponseChannel.ts#L207-L254
[s-env]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/config/env.ts#L1-L6
[s-inputtype]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/shared/enums/InputType.ts#L1-L5
[s-exchange-assistant]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/entity/ExchangeTemplate.ts#L50
[s-agent-description]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/entity/Agent.ts#L26
[s-experiment]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/entity/Experiment.ts#L17-L40
[s-instantiate]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/channels/experiment/PostOneExperimentChannel.ts#L118-L185
[s-message-created]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/main/entity/Message.ts#L40-L41
[s-keys-text]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/renderer/src/components/Messages/TextInput.tsx#L105-L122
[s-keys-send]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/renderer/src/components/Messages/TextInput.tsx#L48-L66
[s-scale]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/renderer/src/components/Messages/ScaleInput.tsx#L49-L95
[s-scale-complete]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/renderer/src/components/Messages/MessagesSlice.ts#L115-L120
[s-hardlimit]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/renderer/src/components/Messages/MessagesPane.tsx#L70-L85
[s-markdown]: https://github.com/juancarlosfarah/botticelli/blob/32255924b87ae1008d2c5ffa0292b9183df7c6a1/src/renderer/src/components/Messages/ChatBubble.tsx#L89
[m-tree]: https://github.com/juancarlosfarah/botticelli/tree/9b332680738be4b95982ed8b816b79c2ea9c843f
[m-env]: https://github.com/juancarlosfarah/botticelli/blob/9b332680738be4b95982ed8b816b79c2ea9c843f/src/main/config/env.ts#L1-L6
[m-gen-layers]: https://github.com/juancarlosfarah/botticelli/blob/9b332680738be4b95982ed8b816b79c2ea9c843f/src/main/channels/response/GenerateResponseChannel.ts#L119-L136
[n-prompt-fields]: ../src/renderer/src/components/common/PromptField.tsx#L9-L13
[n-instantiate]: ../src/main/quiet/instantiate.ts#L18
[n-generate]: ../src/main/quiet/exchangeService.ts#L112-L150
[n-scale]: ../src/renderer/src/components/Messages/ScaleInput.tsx#L55-L70
[n-scale-check]: ../src/renderer/src/components/Messages/MessagesSlice.ts#L136-L140
[n-triggers]: ../src/shared/quiet/triggers.ts#L67
[n-count-time]: ../src/main/quiet/exchangeService.ts#L56-L73
[n-idle-timer]: ../src/renderer/src/components/Messages/MessagesPane.tsx#L80-L95
[n-criterion]: ../src/main/quiet/exchangeService.ts#L79-L105
[n-turn]: ../src/main/quiet/exchangeService.ts#L158-L181
[n-complete]: ../src/main/quiet/exchangeService.ts#L43-L53
[n-layers-order]: ../src/shared/quiet/promptLayers.ts#L27
[n-layers-skip]: ../src/shared/quiet/promptLayers.ts#L56
[n-compose]: ../src/shared/quiet/promptLayers.ts#L71
[n-layers-exchange]: ../src/main/quiet/conversation.ts#L54-L62
[n-load-messages]: ../src/main/quiet/exchangeService.ts#L32-L37
[n-question-call]: ../src/main/quiet/conversation.ts#L102-L115
[n-experiment-prompt]: ../src/main/entity/Experiment.ts#L34
[n-participant-prompt]: ../src/main/entity/Agent.ts#L37
[n-generation]: ../src/main/entity/Message.ts#L44
[n-export]: ../src/main/channels/experiment/ExperimentFileChannels.ts#L166
[n-import]: ../src/main/channels/experiment/ExperimentFileChannels.ts#L247
[n-markdown]: ../src/renderer/src/components/Messages/ChatBubble.tsx#L102
[n-keys-origin]: ../src/main/entity/KeyPressEvent.ts#L18
[n-keys-text]: ../src/renderer/src/components/Messages/TextInput.tsx#L55-L62
[n-providers]: ../src/shared/llm/providers.ts#L6
[n-adapters]: ../src/main/llm/adapters
