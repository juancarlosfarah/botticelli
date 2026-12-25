# Contributing to Botticelli

Bug reports, questions and pull requests are welcome.

## Reporting a problem

Open an [issue](https://github.com/juancarlosfarah/botticelli/issues) with
what you did, what you expected, what happened instead, and your system and
version of Botticelli. The log helps
([where it is](docs/installing.md#where-your-data-is)).

Never attach participant data, recordings, databases or API keys to an issue,
and check screenshots and logs for them first. Report security problems
privately, as [SECURITY.md](SECURITY.md) explains.

## Setting up

You need Git and Node.js 22.12 or later; CI uses 24, the version inside
Electron 45. Corepack, which comes with Node.js 22 and 24, provides the
version of Yarn the project uses.

The repository's history holds Yarn's packages, about 400 MB, which the
repository no longer keeps: `yarn install` downloads them. With
`--filter=blob:none`, Git downloads the files of earlier versions only when
a command needs them, such as `git log -p`:

```bash
git clone --filter=blob:none https://github.com/juancarlosfarah/botticelli.git
```

```bash
cd botticelli
corepack enable
yarn install
yarn dev
```

`yarn dev` starts the app with a database in the current folder. When it runs
from source, Botticelli also reads API keys from `OPENAI_API_KEY`,
`ANTHROPIC_API_KEY`, `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) and
`OPENAI_COMPATIBLE_API_KEY` ([Language models](docs/language-models.md)).
Keep keys in your environment or in the app, never in a file in the
repository.

Voice input needs whisper.cpp, which the installers include. To use it from
source, follow [Voice input](docs/releasing.md#voice-input).

## Making a change

- Branch from `main` and open a pull request into `main`.
- Add tests for new behaviour. `yarn test` runs them (Vitest).
  `yarn test:e2e` runs the whole app too, with personas who take part in
  interviews: see [End-to-end tests](e2e/README.md).
- Format and lint the files you changed, for example
  `yarn prettier --write src/main/foo.ts` and `yarn eslint src/main/foo.ts`.
  (`yarn format` and `yarn lint` change the whole repository, including files
  that do not follow the rules yet.)
- `yarn typecheck` reports errors that predate this guide. Do not add new
  ones.
- Write commit messages as
  [Conventional Commits](https://www.conventionalcommits.org/): `feat:`,
  `fix:`, `docs:`, `ci:`, `chore:` and so on.
- Describe changes that matter to users in [CHANGELOG.md](CHANGELOG.md),
  under "Unreleased".
- If you change the database entities, check that a database made by the
  previous version still opens and keeps its rows: TypeORM updates it in
  place when the app starts.

Every pull request runs the tests and builds the installers for macOS,
Windows and Linux. They are attached to the run, under its Summary.
[Building and releasing](docs/releasing.md) explains the workflow.

## Participant data

Botticelli stores what participants write and say. Never commit a database,
recordings, exports or screenshots that show participants' answers, not even
in a test fixture: use made-up data. `.gitignore` excludes the usual files,
but check `git status` before you commit.

## Licence

Contributions are accepted under the licence of the project, the GNU Affero
General Public License, version 3 only (see the
[README](README.md#-license)). You keep the copyright in what you contribute:
the notices name the authors, that is, everyone who has contributed.

Start each new source file with the two lines that the others carry, with the
year in which you write it:

```ts
// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
```

Use `/* … */` in CSS, `<!-- … -->` in HTML (after the doctype) and `#` in shell
scripts (after the `#!` line). `yarn test` checks that every source file has
them.
