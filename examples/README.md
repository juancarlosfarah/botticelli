# Examples

Experiment files that Botticelli can import (**Experiments → Import…**). The format is described in
[`../docs/experiment-file-format.md`](../docs/experiment-file-format.md).

## `riph-case-study.botticelli.json`

The configuration of the case study in the article that introduces the QuIET framework: interviews
about a robot-induced presence hallucination task, run with 28 participants in 2024. It is also built
into the app: **Experiments → Load case-study example**.

- **Familiarization**: _Robot Questionnaire (Habituation)_, three Exchanges that introduce the chat
  (Triggers after 3, 2 and 1 replies).
- **Two interviews**, one after each robot task: _Robot Questionnaire (Synchronous)_ and _Robot
  Questionnaire (Asynchronous)_, nine Exchanges each: an open question, four questions about specific
  aspects of the experience (self-touch, other-touch, presence, loss of agency) and four ratings of
  the same statements on a scale of 1 to 7. Their Triggers fire after 6, 4, 4, 4, 4, 1, 1, 1 and 1
  replies.
- **Interviewer**: one, with `gpt-4o-2024-05-13` and the API's default parameters.
- **Prompt layers**: the Interviewer, Interaction and Exchange prompts. The study had no Experiment
  or Participant prompt, and no Trigger judged by a language model.

The texts (prompts, cues, instructions and messages to participants) and the reply counts were taken
from the database of the study, where every participant's Interactions were created from these
templates, and match the prompts and cues printed in the article's supplementary material. The
model is not stored in that database; it comes from the article.

To run the case study as it was run: the order of the two robot tasks was counterbalanced across
participants (15 of the 28 did the asynchronous task, and its interview, first), and this file has the
synchronous interview first. Use **New Experiment** to make a second Experiment from the same Interactions
in the order Habituation, Asynchronous, Synchronous.
If OpenAI no longer serves `gpt-4o-2024-05-13`, choose another model in the Interviewer's settings;
the study's results were obtained with this one.
