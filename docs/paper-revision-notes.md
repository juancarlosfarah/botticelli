# Proposed revisions to the QuIET article (software)

Proposals for the first author. The manuscript is not edited from this repository. Section, figure
and line numbers refer to the submitted version of `main.tex` and `supplementary.tex`. Placeholders
are in square brackets. The evidence for each item is in [paper-parity.md](paper-parity.md).

The dataset's own revision notes propose the data availability statement and two changes to
Supplementary S2 that this page also lists (R3 and R4); the wording below agrees with theirs.

## 1. Cite the software

Two versions of Botticelli matter to the article, and each gets its own DOI from Zenodo's GitHub
integration:

- **The version used in the case study**: commit `3225592` (July 2024), archived under the Git tag
  `farah2026capturing`. It is the code that ran the interviews (paper-parity.md, "Versions
  compared"). Its Zenodo record is titled after the article, like the article's analysis code and
  data: _Botticelli: the conversational agent used in "[article title]"_.
- **The version the article describes in §3.4**: the first public release, `v1.0.0`. It has the five
  prompt layers, the three Trigger conditions, several model providers and experiment files, which
  the study version did not have.

Zenodo also gives a concept DOI that always resolves to the latest version; cite the version DOIs in
the article.

**Reference-list entries** (Elsevier Harvard, as in the article's other references):

> Farah, J.C., [authors], [year]. Botticelli, version 1.0.0 [Computer software]. Zenodo.
> https://doi.org/10.5281/zenodo.[v1.0.0]
>
> Farah, J.C., [authors], [year]. Botticelli: the conversational agent used in "[article title]"
> (Git tag farah2026capturing, July 2024) [Computer software]. Zenodo.
> https://doi.org/10.5281/zenodo.[study]

`[year]` is the year of the Zenodo record, which for the study version is the year it is archived,
not 2024. The authors are to be confirmed: the software's commit history does not match the
article's CRediT "Software" roles.

```bibtex
@misc{botticelli_v1,
  author    = {Farah, Juan Carlos and [authors]},
  title     = {Botticelli},
  year      = {[year]},
  note      = {Version 1.0.0. Computer software},
  publisher = {Zenodo},
  doi       = {10.5281/zenodo.[v1.0.0]},
  url       = {https://doi.org/10.5281/zenodo.[v1.0.0]}
}

@misc{botticelli_study,
  author    = {Farah, Juan Carlos and [authors]},
  title     = {Botticelli: the conversational agent used in ``[article title]''},
  year      = {[year]},
  note      = {Version used in the case study (Git tag farah2026capturing, July 2024). Computer software},
  publisher = {Zenodo},
  doi       = {10.5281/zenodo.[study]},
  url       = {https://doi.org/10.5281/zenodo.[study]}
}
```

**Where to cite**, keeping both citations out of the anonymized manuscript:

- §3.4, line 536: cite version 1.0.0 with the name.

  ```latex
  ... in \ifanonymous an\else\emph{Botticelli}~\citep{botticelli_v1}, an\fi{} Electron desktop application ...
  ```

- §5.1, after line 608 (or at the start of the section): name the version that ran the interviews.

  ```latex
  \ifanonymous\else The interviews were conducted with the version of \toolname{} archived as \citet{botticelli_study}.\fi
  ```

## 2. Code availability

A statement for the back matter, next to the data availability statement (or merged into it: the
dataset's proposed statement already names "the Botticelli application at [DOI]", which should be
`[v1.0.0]` below).

**Camera-ready version:**

> **Code availability.** Botticelli, the reference implementation of the QuIET model, is free
> software released under the [GNU Affero General Public License, version 3] at
> https://github.com/juancarlosfarah/botticelli. Version 1.0.0, described in Section 3.4, is archived
> at https://doi.org/10.5281/zenodo.[v1.0.0], and the version that conducted the interviews of the
> case study at https://doi.org/10.5281/zenodo.[study]. Installers for macOS, Windows and Linux are
> published with every version from 1.0.0 on. The configuration of the case study is
> distributed with the dataset and with the software (`examples/riph-case-study.botticelli.json`), and
> can be loaded into Botticelli to run the same interviews. The analysis code is available at
> [analysis code DOI].

**Anonymized version, during review:**

> **Code availability.** The software and the configuration of the case study will be deposited in a
> public repository with a DOI on acceptance; their location is withheld for double-anonymized
> review.

The licence is still to be confirmed; the statement should name the one adopted.

## 3. Differences between the article and the code

Items R1 to R4 correct or complete what the article says. R5 to R9 are optional precisions.

### R1. The conversation history is the active Exchange's (§3.3, Fig. 1, §5.1)

In both the study version and the current version, each call to the model sends the prompt layers
followed by the messages of the active Exchange only: its cue, the participant's replies and the
Interviewer's Questions so far. The Interviewer does not see earlier Exchanges. The article speaks of
"the conversation history" without saying so.

- §3.3, line 530:

  ```latex
  At each call to the underlying LLM, the configured layers are prepended, in the fixed order of
  Table~\ref{tab:quiet-prompts}, to the conversation history of the active Exchange (its cue, the
  participant's replies, and the Interviewer's Questions so far), from the most general (the
  Interviewer prompt) to the most specific (the Exchange prompt).
  ```

- Fig. 1 caption, line 460: "... are prepended to the conversation history of the active Exchange,
  from the most general to the most specific."
- §5.1, after line 608, so that readers of the case study know what the Interviewer saw:

  ```latex
  Each call to the LLM included only the messages of the active Exchange, so the Interviewer did not
  see the participant's answers to earlier Exchanges.
  ```

### R2. The study version had no Experiment or Participant layer (§5.1, Fig. 2, S2)

The article says the Experiment and Participant prompts were left empty. The version used in the
study did not have these two layers: it sent the Interviewer, Interaction and Exchange prompts only.
The effect is the same (participants were anonymous to the Interviewer), so this is a low-priority
precision.

- §5.1, line 608:

  ```latex
  Of the five QuIET prompt layers, we configured the Interviewer, Interaction, and Exchange prompts
  for this case study. The version of \toolname{} used in the study did not yet implement the
  Experiment and Participant layers, which is equivalent to leaving them empty: participants were
  anonymous to the Interviewer.
  ```

- Fig. 2 caption, line 619: "The Experiment and Participant layers were not used, so participants
  were anonymous to the Interviewer."
- Supplementary S2, line 188: "... the Experiment and Participant layers were not used and are
  therefore not shown."

### R3. The Likert Exchange prompt was never sent (Supplementary S2)

Submitting a rating completed the Exchange without a call to the model, so the Likert Exchange prompt
printed in S2 was configured but never sent. The dataset's notes found the same in the data (every
Likert Exchange holds the cue and the rating only).

- Supplementary S2, after line 243 (the dataset's wording):

  ```latex
  This prompt was configured, but the application completed Likert Exchanges on the participant's
  rating without a call to the model.
  ```

- Optionally, in the same paragraph, the rating input, which the article does not describe:
  "Participants answered by selecting one of seven buttons labeled 1 to 7, anchored _Not At All_
  and _Very Strongly_."

### R4. The Likert cue ends with a question mark (Supplementary S2)

As deployed, the statement in the Likert cue is set in bold and followed by a question mark, as in the
aspect-specific cues. S2 gives the cue with a full stop.

- Supplementary S2, line 242:

  ```latex
  The four Likert Exchanges reuse the statement of the corresponding aspect-specific cue, prefixed
  with ``On a scale of 1--7, please respond to the following statement:'' and, as in those cues, set
  in bold and followed by a question mark.
  ```

### R5. The familiarization Triggers (optional, §5.3 or S2)

The familiarization Interaction's Triggers fired after three, two and one replies; the article gives
no counts. At line 637: "... followed by a practice Likert scale question, with Triggers after three,
two, and one replies." Its prompts and cues are not in S2; they are in the configuration file
distributed with the dataset and the software, which S2 could mention.

### R6. The Interviewer is chosen per Exchange (optional, §3.2 or §3.4)

§3.2 (line 500) attaches the Interviewer to the Experiment. In Botticelli each Exchange names its
Interviewer, so an Experiment can combine several; in the case study one Interviewer conducted every
Exchange. A sentence for §3.4: "In \toolname{}, each Exchange names its Interviewer, so that an
Experiment can also combine several Interviewers."

### R7. Which version is agnostic to the model (§3.4)

The version used in the study called OpenAI's API only, with the model fixed in the code. Version
1.0.0 lets each Interviewer and Evaluator use its own model from OpenAI, Anthropic or Google, or from
any server compatible with OpenAI's API, including locally hosted models. At line 541:

```latex
The implementation is agnostic to the study domain and to the underlying LLM: since version~1.0.0,
each agent can use a model from OpenAI, Anthropic, or Google, or from any server compatible with
OpenAI's API, including locally hosted models.
```

This also supports the Limitations (§7.5): rerunning the case study with other models only needs a
change of the Interviewer's model in the configuration file.

### R8. One file for the configuration (optional, §3.2 or §3.4)

§3.2 (line 503) says the configuration travels with the data. Since version 1.0.0 this is literal: "In
\toolname{}, an Experiment can be exported as a single documented file that holds its whole
configuration and, optionally, the participants' conversations and keystroke timings, and that can be
imported again."

### R9. A record of each Question (optional, §3.1 or §3.4)

§3.1 says the conversation is recorded with the configuration that produced it. In the study version
both were in the same database, but what was sent with each Question was not recorded, so the record
of the study relies on the configuration not having changed (the dataset checked that every
participant's Interactions and Exchanges matched their templates). Since version 1.0.0 each Question
is stored with the model, the parameters and the prompt layers that produced it: "Since version
1.0.0, \toolname{} stores each Question with the model, the parameters, and the prompt layers that
produced it."

## 4. Checked, no change needed

The model and its default parameters; the Triggers at 6, 4 and 1 replies; the counterbalanced order
(two Experiments in the study database); the same structure and prompts in both interviews; the text
of every prompt and cue in S2 apart from R3 and R4; the order of the prompt layers, with the Exchange
prompt last (§6.1); Markdown in the chat; timestamps and keystroke timing (with the study version's
gaps, documented in the dataset); continuing past the Trigger, which the app offered with a message
asking whether the participant had shared everything (the dataset's notes give the counts).
