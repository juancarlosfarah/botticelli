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
than `yarn install`. On Linux it needs a display, for example `xvfb-run -a yarn test:e2e`. The first run also
builds and packs the app, which takes a few minutes. Later ones do so only if its code has changed.

Everything after the command goes to [Playwright](https://playwright.dev/docs/test-cli):

```bash
yarn test:e2e -g "Brief"     # only the tests with this name
E2E_SHOW=1 yarn test:e2e     # show the app's windows, which are invisible otherwise
E2E_WORKERS=1 yarn test:e2e  # one app at a time, on a busy computer
E2E_SLOW_DISK=300 yarn test:e2e  # each change of the database takes 300 ms longer
E2E_STALLS=6000 yarn test:e2e    # now and then, the app stands still for 6 seconds
```

Some things are stored only after they are on the screen. A test that does not wait for that passes most of the
time, and fails every time on a slow disk. The computers in CI also stand still for some seconds now and then, so
no test may count on something to happen soon. To find one that does, try both.

`node e2e/run.mjs --parts=e2e` runs one part alone: `build`, `pack`, `unit`, `e2e` or `report`. One more part,
`mutation`, runs only if you name it, because it takes much longer than the others (see below).

## Your data is safe

The computer that runs the tests may hold a real study. The app under test therefore starts through
[`app/bootstrap.cjs`](app/bootstrap.cjs), which gives it a temporary folder of its own and stops it before it
uses any other. It also keeps the app off the network and out of the system's keychain.
[`tests/guard.spec.ts`](tests/guard.spec.ts) tests exactly that.

## What is where

| Folder         | What it holds                                                                             |
| -------------- | ----------------------------------------------------------------------------------------- |
| `app/`         | Starts the app and uses its screens as a researcher or a participant would                |
| `model/`       | The simulated model, a local server that plays every provider and can fail on demand      |
| `personas/`    | Who takes part: how they type, what they say and what they do                             |
| `experiments/` | The Experiments that they take part in                                                    |
| `databases/`   | Databases as two earlier versions of the app left them, with invented interviews          |
| `checks/`      | Compares requests, database and exports with what should be there, without the app's code |
| `matrix/`      | What has to work, the known bugs, and what the suite does not test                        |
| `tests/`       | The tests                                                                                 |
| `packed/`      | Packs the app as its installers hold it, with the guard inside                            |
| `coverage/`    | Counts which code runs, in the app and in the unit tests alike                            |
| `mutation/`    | Puts faults into the core of the app, to see whether the unit tests notice them           |
| `dashboard/`   | Turns the result files into one HTML page                                                 |
| `live/`        | Checks with real providers, which the suite never runs                                    |

## Personas

The first three personas take part as the participants of the case study did as a group: their replies and
their interviews are as long, in rounded ranges that each hold at least five participants. How fast they type,
and how often they pause and correct themselves, is invented, because the study's article does not report it.
All numbers are in [`personas/ranges.json`](personas/ranges.json). What the personas say was written for the
tests, about a walk around a lake.

The others are there for the edge cases, whatever the study's participants may have done: they send nothing,
write hundreds of words, paste, use other scripts, do not wait for answers, try to give the Interviewer another
task, or leave again and again.

Every persona presses its keys one by one, with the same rhythm in every run and all waits shortened by the
same factor, so that the recording of key presses is tested as well.

## The matrix

[`matrix/matrix.json`](matrix/matrix.json) lists what has to work, with a normal case and edge cases for each
row. A test names the cases whose outcome it checks:

```ts
test('…', { annotation: covers('triggers/replies/normal') }, async ({ app }) => { … });
```

[`tests/matrix.spec.ts`](tests/matrix.spec.ts) compares the matrix with the source. It fails if the app has a
screen, a request, a table, a provider, a prompt layer or a condition of a Trigger without a row.

When a test finds a bug, the test stays as it is. The bug goes into a file of its own in
[`matrix/bugs`](matrix/bugs) with the cases that it breaks, and `knownBug` marks the one expectation that
fails, until a pull request of its own fixes the bug.

## Everything has to stay covered

A run fails if a test fails or passes only when tried again, if no test checks one of the cases in the matrix, or
if one of the measures falls below `minimum.json`, however good the reasons for that are. Comments that hide code
from the count are not used.

Code that no test can reach is listed in `coverage/gaps.json` with the reason, which the dashboard shows. A
complete run fails if code without a reason never ran, or if code with one did. Some code runs on one system
only: its reason names the systems with `on`, and counts only where none of them took part.

## In CI

Every pull request runs the suite on macOS, Windows and Linux, where several computers share the tests of each
system. The last job, `Dashboard`, joins their results, so that the measures are those of the whole suite. The page
of the workflow run shows the outcome in short, and has the dashboard as its artifact `e2e-dashboard`. The earlier
runs that a dashboard lists are those on `main`.

A pull request into the branch of another one is tested on Linux alone, and on the other two once its base is
`main`. To test any state on all three, push it to a branch named `ci/…`.

These Macs have Intel processors. One more job, `Apple silicon, packed app`, tests the app as people with a newer
Mac get it. GitHub is short of those: it gives up after 15 minutes, and "was not acquired by Runner" stands where
the job's log would be. "Re-run failed jobs" tries again. `Dashboard` does not wait for it, and does not count it.

## Faults on purpose

That a line runs in a test does not mean that anybody would notice if it did something else. So a tool,
[Stryker](https://stryker-mutator.io), puts one small fault after the other into the core of the app, such as
`<` instead of `<=`, and runs the unit tests against each. The core is what an interview depends on: Triggers,
prompts, storage, Experiment files and providers.

```bash
node e2e/run.mjs --parts=mutation,report
```

This takes about 20 minutes in CI, where it happens twice a week, when somebody starts the workflow by hand, and for
a branch named `mutation/…`.

The dashboard shows how many of the faults the tests noticed, and lists the others. Each of those needs a better
test, simpler code, or an entry in `mutation/survivors.json` that says why it does no harm: without one, the run
fails, as it does if the tests notice a fault that has a reason. Only the unit tests take part, because the app
would have to be built and started for every fault. Faults that only change what the log says are left out, and
the dashboard says how many there were.

## Real providers

[`live/live.spec.ts`](live/live.spec.ts) asks a real provider for one Question. This costs a little money and
sends the text of the test to the provider, so it only happens if you name the provider and give its key:

```bash
node e2e/run.mjs --parts=build
E2E_LIVE=openai OPENAI_API_KEY=… yarn playwright test --config e2e/live
```
