<!-- SPDX-FileCopyrightText: 2026 the authors -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# End-to-end tests

Personas take part in complete interviews with the real app, and the tests compare what the app sent,
stored and exported with what the personas typed. One command builds the app, runs everything and writes
a dashboard:

```bash
yarn test:e2e
```

Open `e2e/.results/dashboard.html` afterwards. The suite needs no network, no API key and no other setup
than `yarn install`. On Linux it needs a display, for example `xvfb-run -a yarn test:e2e`.

Everything after the command goes to [Playwright](https://playwright.dev/docs/test-cli):

```bash
yarn test:e2e -g "Brief"     # only the tests with this name
E2E_SHOW=1 yarn test:e2e     # show the app's windows, which are invisible otherwise
E2E_WORKERS=1 yarn test:e2e  # one app at a time, on a busy computer
```

## Your data is safe

The computer that runs the tests may hold a real study. The app under test therefore starts through
[`app/bootstrap.cjs`](app/bootstrap.cjs), which gives it a temporary folder of its own and stops it before it
uses any other. It also keeps the app off the network and out of the system's keychain.
[`tests/guard.spec.ts`](tests/guard.spec.ts) tests exactly that.

## What is where

| Folder       | What it holds                                                                             |
| ------------ | ----------------------------------------------------------------------------------------- |
| `app/`       | Starts the app and uses its screens as a researcher or a participant would                |
| `model/`     | The simulated model, a local server that plays every provider and can fail on demand      |
| `personas/`  | Who takes part: how they type, what they say and what they do                             |
| `checks/`    | Compares requests, database and exports with what should be there, without the app's code |
| `matrix/`    | What has to work, the known bugs, and what the suite does not test                        |
| `tests/`     | The tests                                                                                 |
| `coverage/`  | Counts which code runs, in the app and in the unit tests alike                            |
| `dashboard/` | Turns the result files into one HTML page                                                 |

## Personas

The first three personas take part as the participants of the case study did as a group: their replies and
their interviews are as long, in rounded ranges that each hold at least five participants. How fast they type,
and how often they pause and correct themselves, is invented, because the study's article does not report it.
All numbers are in [`personas/ranges.json`](personas/ranges.json). What the personas say was written for the
tests, about a walk around a lake.

Every persona presses its keys one by one, with the same rhythm in every run and all waits shortened by the
same factor, so that the recording of key presses is tested as well.

## The matrix

[`matrix/matrix.json`](matrix/matrix.json) lists what has to work, with a normal case and edge cases for each
row. A test names the cases whose outcome it checks:

```ts
test('…', { annotation: covers('triggers/replies/normal') }, async ({ app }) => { … });
```

When a test finds a bug, it stays as it is. The bug goes into a file of its own in [`matrix/bugs`](matrix/bugs) with the
cases that it breaks, and `knownBug` marks the one expectation that fails, until a pull request of its own
fixes the bug.

## Everything has to stay covered

A run fails if a test fails or passes only when tried again, or if one of the measures falls below
`minimum.json`. Raise those numbers when the measures go up. Code that cannot be covered is listed with its
reason in `coverage/gaps.json`, and shown on the dashboard. Comments that hide code from the count are not
used.
