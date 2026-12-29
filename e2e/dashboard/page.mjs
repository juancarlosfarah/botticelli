// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'node:fs';
import { stripVTControlCharacters } from 'node:util';

/** The dashboard: one HTML file that needs nothing else, not even a network. */
const asset = (name) => fs.readFileSync(new URL(name, import.meta.url), 'utf8');

class Html {
  constructor(text) {
    this.text = text;
  }
}

const escape = (value) => {
  if (value instanceof Html) return value.text;
  if (Array.isArray(value)) return value.map(escape).join('');
  if (value === null || value === undefined || value === false) return '';
  return String(value).replace(
    /[&<>"']/g,
    (character) => `&#${character.charCodeAt(0)};`,
  );
};

/** Escapes everything that is put into it, except HTML made by itself. */
const html = (strings, ...values) =>
  new Html(
    strings.reduce(
      (text, string, index) => text + escape(values[index - 1]) + string,
    ),
  );

// ------------------------------------------------------------------- words

/** A sentence from the data files, where `code` stands between backticks. */
const prose = (text) =>
  text.split('`').map((part, n) => (n % 2 ? html`<code>${part}</code>` : part));

const percent = (value) =>
  value === 100 ? '100%' : `${(Math.floor(value * 10) / 10).toFixed(1)}%`;

const number = (value) => value.toLocaleString('en');

const plural = (count, one, many = `${one}s`) =>
  `${number(count)} ${count === 1 ? one : many}`;

const duration = (seconds) => {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
};

const moment = (iso) =>
  new Date(iso).toLocaleString('en-GB', {
    dateStyle: 'long',
    timeStyle: 'short',
  });

const STATES = {
  passed: { mark: '✓', style: 'good', label: 'Passed' },
  failed: { mark: '✕', style: 'critical', label: 'Failed' },
  flaky: { mark: '↻', style: 'serious', label: 'Flaky' },
  'known bug': { mark: '!', style: 'warning', label: 'Known bug' },
  skipped: { mark: '–', style: 'muted', label: 'Skipped' },
  'not tested': { mark: '○', style: 'muted', label: 'Not tested' },
  elsewhere: { mark: '·', style: 'muted', label: 'On another system' },
};

const mark = (state) =>
  html`<span class="mark ${STATES[state].style}" aria-hidden="true"
    >${STATES[state].mark}</span
  >`;

/** From the worst to the best that can be said about something. */
const ORDER = [
  'failed',
  'flaky',
  'known bug',
  'skipped',
  'not tested',
  'passed',
  'elsewhere',
];
const worst = (states) => ORDER.find((state) => states.includes(state));

/** The cases that this run could test. */
const casesOf = (rows) =>
  rows.flatMap((row) => row.cases).filter(({ state }) => state !== 'elsewhere');

const badge = (state) =>
  html`<span class="badge">${mark(state)}${STATES[state].label}</span>`;

const section = (id, title, intro, body) => html`
  <section id="${id}">
    <h2>${title}</h2>
    ${intro && html`<p class="intro">${intro}</p>`} ${body}
  </section>
`;

// ------------------------------------------------------------------ header

function verdictOf({ problems, tests, mutation, bugs: known }) {
  const bugs = bugsShown({ tests, bugs: known }).length;
  if (problems.length) return plural(problems.length, 'problem');
  if (bugs) return `No new problem, ${plural(bugs, 'known bug')}`;
  if (!tests.length && mutation) return 'Every missed fault has a reason';
  return 'Every test passed';
}

function header(summary) {
  const { run, problems, entry } = summary;
  const good = !problems.length;
  const facts = [
    run.startedAt && moment(run.startedAt),
    run.commit &&
      `commit ${run.commit.slice(0, 7)}${
        run.branch ? ` on ${run.branch}` : ''
      }${run.changed ? ', with changes that are not committed' : ''}`,
    run.platforms.join(', '),
    entry.seconds && `took ${duration(entry.seconds)}`,
  ].filter(Boolean);
  return html`
    <header>
      <p class="product">Botticelli, end-to-end tests</p>
      <h1>${mark(good ? 'passed' : 'failed')} ${verdictOf(summary)}</h1>
      <p class="facts">${facts.join(' · ')}</p>
      ${run.partial &&
      html`<p class="note">
        Only some of the tests ran, so the measures below say nothing about the
        whole suite.
      </p>`}
      ${run.asleep > 0 &&
      html`<p class="note">
        The computer slept for ${duration(run.asleep)} during this run. Tests
        that it interrupted may have failed only because of that.
      </p>`}
      ${!good &&
      html`<ul class="problems">
        ${problems.map((problem) => html`<li>${problem.split('\n')[0]}</li>`)}
      </ul>`}
    </header>
  `;
}

// ---------------------------------------------------------------- measures

const meter = (label, value, detail) => html`
  <div class="meter">
    <div class="meter-text">
      <span>${label}</span><strong>${percent(value)}</strong>
    </div>
    <div
      class="track"
      role="meter"
      aria-label="${label}"
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow="${Math.floor(value * 10) / 10}"
    >
      <div class="fill" style="width: ${value}%"></div>
    </div>
    <p class="detail">${detail}</p>
  </div>
`;

/** They are not part of every run: what counts is whether the code is the same. */
const measuredWhen = ({ current, measuredAt, changed }) =>
  current
    ? null
    : `Measured on ${moment(measuredAt)}. ${
        changed
          ? `Since then, ${plural(changed, 'file')} of the core logic changed.`
          : 'The core logic has not changed since.'
      }`;

function measures({ entry, coverage, matrix, mutation }) {
  const of = ({ covered, total }) => `${number(covered)} of ${number(total)}`;
  const cases = casesOf(matrix.flatMap(({ rows }) => rows));
  const passing = cases.filter(({ state }) => state === 'passed').length;
  const alone = (kind) =>
    percent(
      (100 * coverage.alone[kind].lines.covered) / coverage.total.lines.total,
    );
  return html`
    <div class="measures">
      <div>
        <h3>Code that ran</h3>
        ${meter('Lines', entry.measures.lines, of(coverage.total.lines))}
        ${meter(
          'Branches',
          entry.measures.branches,
          of(coverage.total.branches),
        )}
        ${meter(
          'Functions',
          entry.measures.functions,
          of(coverage.total.functions),
        )}
        <p class="detail">
          The end-to-end tests alone reach ${alone('end-to-end')} of the lines,
          the unit tests alone ${alone('unit')}.
        </p>
      </div>
      <div>
        <h3>What has to work</h3>
        ${meter(
          'Cases of the matrix',
          entry.measures.matrix,
          `${number(passing)} of ${number(cases.length)} have a passing test`,
        )}
      </div>
      <div>
        <h3>Faults that the tests catch</h3>
        ${mutation
          ? html`${meter(
                'Mutation testing',
                mutation.score,
                `${number(mutation.detected)} of ${number(
                  mutation.valid,
                )} faults put into the core logic`,
              )}
              <p class="detail">${measuredWhen(mutation)}</p>`
          : html`<p class="empty">
              Not measured yet. Mutation tests run by themselves, on a schedule
              or by hand.
            </p>`}
      </div>
    </div>
  `;
}

function counts({ tests, units }) {
  const all = [...tests, ...units];
  const total = (state) => all.filter((test) => test.state === state).length;
  return html`
    <ul class="counts">
      ${['passed', 'failed', 'flaky', 'known bug', 'skipped'].map(
        (state) =>
          html`<li class="${total(state) ? '' : 'none'}">
            ${mark(state)}<strong>${number(total(state))}</strong>
            ${state === 'known bug' ? 'with a known bug' : state}
          </li>`,
      )}
    </ul>
    <p class="detail">
      ${plural(tests.length, 'end-to-end test')} and
      ${plural(units.length, 'unit test')}.
    </p>
  `;
}

// --------------------------------------------------------------- attention

// without the colors that the test runner writes for a terminal
const plain = stripVTControlCharacters;

function attention({ tests, units, entry }) {
  const several = entry.platforms.length > 1;
  const shown = [...tests, ...units]
    .filter(({ state }) => !['passed', 'known bug'].includes(state))
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  if (!shown.length) {
    return html`<p class="empty">
      Nothing: every test ran, and none failed or needed a second try.
    </p>`;
  }
  return html`<div class="list">
    ${shown.map(
      (test) =>
        html`<details ${test.state === 'failed' && new Html('open')}>
          <summary>
            ${badge(test.state)}
            <span class="grow"
              >${test.name}${several && ` (${test.platform})`}</span
            >
            <span class="where"
              >${test.file}${test.line && `:${test.line}`}</span
            >
          </summary>
          <div class="evidence">
            ${test.reason && html`<p>${test.reason}</p>`}
            ${test.error && html`<pre>${plain(test.error)}</pre>`}
            ${test.screenshot &&
            html`<img
              alt="The app when the test failed"
              src="data:image/png;base64,${test.screenshot}"
            />`}
            ${test.log &&
            html`<details>
              <summary>The app's log</summary>
              <pre>${test.log}</pre>
            </details>`}
          </div>
        </details>`,
    )}
  </div>`;
}

// -------------------------------------------------------------- known bugs

/** The known bugs that this run showed again, with the tests that did. */
const bugsShown = ({ tests, bugs }) =>
  bugs
    .map((bug) => ({
      ...bug,
      tests: [
        ...new Set(
          tests
            .filter((test) => test.bugs.includes(bug.id))
            .map(({ name }) => name),
        ),
      ],
    }))
    .filter((bug) => bug.tests.length);

function knownBugs(summary) {
  const shown = bugsShown(summary);
  if (!shown.length) return html`<p class="empty">None in this run.</p>`;
  return html`<div class="list">
    ${shown.map(
      ({ title, effect, fix, cases, tests }) =>
        html`<details>
          <summary>
            ${mark('known bug')}
            <span class="grow">${title}</span>
            <span class="where">${plural(tests.length, 'test')}</span>
          </summary>
          <div class="evidence">
            <p>${prose(effect)}</p>
            <p><strong>Fix:</strong> ${prose(fix)}</p>
            <p class="where">
              Breaks ${cases.join('; ')}. Shown by ${tests.join('; ')}.
            </p>
          </div>
        </details>`,
    )}
  </div>`;
}

// ---------------------------------------------------------------- personas

function personaGrid({ personas, scenarios, tests }) {
  const used = scenarios.filter(({ id }) =>
    tests.some(({ scenario }) => scenario === id),
  );
  return html`
    <div class="scroll">
      <table class="grid">
        <thead>
          <tr>
            <th scope="col">Persona</th>
            ${used.map(
              ({ name, about }) =>
                html`<th scope="col" title="${about}">${name}</th>`,
            )}
          </tr>
        </thead>
        <tbody>
          ${personas.map(
            (persona) =>
              html`<tr>
                <th scope="row">
                  ${persona.name}
                  <span class="detail">${persona.about}</span>
                </th>
                ${used.map(({ id }) => {
                  const states = tests
                    .filter(
                      (test) =>
                        test.scenario === id &&
                        test.personas.includes(persona.id),
                    )
                    .map(({ state }) => state);
                  return html`<td>
                    ${states.length
                      ? badge(worst(states))
                      : html`<span class="none" title="Not combined">·</span>`}
                  </td>`;
                })}
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p class="detail footnote">
      A dot means that no test combines the two. In the first three personas,
      the length of the replies and of the interviews is that of the study's
      participants as a group. Everything else about them is invented.
    </p>
  `;
}

// ------------------------------------------------------------------ matrix

const matrixTable = ({ matrix }) => html`
  <div class="filters" data-filters="matrix">
    <label
      >Show
      <select data-filter="state">
        <option value="">every case</option>
        <option value="open">cases without a passing test</option>
      </select></label
    >
  </div>
  ${matrix.map((area) => {
    const cases = casesOf(area.rows);
    const passing = cases.filter(({ state }) => state === 'passed').length;
    return html`<details
      class="area"
      ${cases.some(({ state }) =>
        ['failed', 'flaky', 'skipped', 'not tested'].includes(state),
      ) && new Html('open')}
    >
      <summary>
        ${mark(worst(cases.map(({ state }) => state)))}
        <span class="grow">${area.name}</span>
        <span class="where">${passing} of ${cases.length}</span>
      </summary>
      <div class="scroll">
        <table class="cases">
          <thead>
            <tr>
              <th scope="col">Case</th>
              <th scope="col">Outcome</th>
              <th scope="col">Checked by</th>
            </tr>
          </thead>
          ${area.rows.map(
            (row) =>
              html`<tbody>
                <tr class="part">
                  <th scope="rowgroup" colspan="3">
                    ${row.name} <span class="where">${row.source}</span>
                  </th>
                </tr>
                ${row.cases.map(
                  (item) =>
                    html`<tr
                      data-state="${['passed', 'elsewhere'].includes(item.state)
                        ? 'passed'
                        : 'open'}"
                    >
                      <td>
                        ${prose(item.expected)}${item.only &&
                        ` (${item.only.join(' and ')} only)`}
                      </td>
                      <td>${badge(item.state)}</td>
                      <td class="where">
                        ${item.tests.map((name) => html`<div>${name}</div>`)}
                      </td>
                    </tr>`,
                )}
              </tbody>`,
          )}
        </table>
      </div>
    </details>`;
  })}
`;

// ---------------------------------------------------------------- coverage

function coverageTable({ coverage }) {
  const open = coverage.files
    .filter(({ gaps }) => gaps.length)
    .sort((a, b) => b.gaps.length - a.gaps.length);
  const full = coverage.files.length - open.length;
  const cell = ({ covered, total }) =>
    total ? percent((100 * covered) / total) : '–';
  if (!open.length) {
    return html`<p class="empty">
      Every line, branch and function of all ${coverage.files.length} files ran.
    </p>`;
  }
  return html`
    <p class="detail">
      ${full} of ${coverage.files.length} files ran completely. The others, with
      the most gaps first:
    </p>
    <div class="scroll tall">
      <table class="files">
        <thead>
          <tr>
            <th scope="col">File</th>
            <th scope="col" class="figure">Lines</th>
            <th scope="col" class="figure">Branches</th>
            <th scope="col" class="figure">Functions</th>
          </tr>
        </thead>
        <tbody>
          ${open.map(
            (file) =>
              html`<tr>
                <th scope="row">
                  <details>
                    <summary>${file.name}</summary>
                    <ul class="gaps">
                      ${file.gaps.map(
                        ({ kind, line, code, reason }) =>
                          html`<li>
                            <span class="where">line ${line}, ${kind}</span>
                            <code>${code}</code>
                            ${reason &&
                            html`<span class="reason">${reason}</span>`}
                          </li>`,
                      )}
                    </ul>
                  </details>
                </th>
                <td class="figure">${cell(file.lines)}</td>
                <td class="figure">${cell(file.branches)}</td>
                <td class="figure">${cell(file.functions)}</td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
  `;
}

// ---------------------------------------------------------------- mutation

function mutationTable({ mutation }) {
  if (!mutation) {
    return html`<p class="empty">Not measured yet.</p>`;
  }
  const leftOut = Object.entries(mutation.leftOut).map(
    ([why, count]) => `${plural(count, 'fault')} not counted: ${why}.`,
  );
  return html`<p class="detail">${leftOut.join(' ')}</p>
    <div class="scroll tall">
      <table class="files">
        <thead>
          <tr>
            <th scope="col">File</th>
            <th scope="col" class="figure">Caught</th>
            <th scope="col" class="figure">Faults</th>
          </tr>
        </thead>
        <tbody>
          ${mutation.files.map(
            (file) =>
              html`<tr>
                <th scope="row">
                  ${file.missed.length
                    ? html`<details>
                        <summary>${file.name}</summary>
                        <ul class="gaps">
                          ${file.missed.map(
                            ({ line, original, replacement, reason }) =>
                              html`<li>
                                <span class="where">line ${line}</span>
                                <code>${original}</code> became
                                <code>${replacement}</code>
                                ${reason &&
                                html`<span class="reason">${reason}</span>`}
                              </li>`,
                          )}
                        </ul>
                      </details>`
                    : file.name}
                </th>
                <td class="figure">${percent(file.score)}</td>
                <td class="figure">${number(file.valid)}</td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>`;
}

// --------------------------------------------------------------- run times

function runTimes({ tests }) {
  const slowest = [...tests].sort((a, b) => b.seconds - a.seconds).slice(0, 12);
  const longest = Math.max(...slowest.map(({ seconds }) => seconds), 1);
  return html`
    <ol class="bars">
      ${slowest.map(
        ({ name, seconds, platform }) =>
          html`<li>
            <span class="bar-name">${name}</span>
            <span class="bar-plot"
              ><span
                class="bar"
                style="width: ${(80 * seconds) / longest}%"
                tabindex="0"
                data-tip="${duration(seconds)}"
                data-tip-label="${name}, ${platform}"
              ></span
              ><span class="bar-value">${duration(seconds)}</span></span
            >
          </li>`,
      )}
    </ol>
  `;
}

// ------------------------------------------------------------------- trend

const SERIES = [
  { key: 'lines', name: 'Lines that ran', slot: 1 },
  { key: 'matrix', name: 'Matrix cases passing', slot: 2 },
  { key: 'mutation', name: 'Faults caught', slot: 3 },
];

function trend({ history }) {
  if (history.length < 2) {
    return html`<p class="empty">
      ${history.length
        ? 'This is the first complete run here. The trend starts with the next one.'
        : 'No complete run here yet.'}
    </p>`;
  }
  const runs = history.slice(-40);
  const [width, height, left, right, top, bottom] = [860, 240, 44, 16, 12, 28];
  const x = (index) =>
    left + ((width - left - right) * index) / (runs.length - 1);
  // the measures are close to 100%, where the full scale would hide a drop
  const lowest = Math.min(
    ...runs.flatMap(({ measures: measured }) =>
      SERIES.map(({ key }) => measured[key]).filter(
        (value) => typeof value === 'number',
      ),
    ),
  );
  const floor = Math.min(90, Math.floor(lowest / 10) * 10);
  const y = (value) =>
    top + ((height - top - bottom) * (100 - value)) / (100 - floor);
  // at most seven lines, each at a round number
  const step = [2, 5, 10].find((size) => (100 - floor) / size <= 6) ?? 20;
  const levels = [0, 1, 2, 3, 4, 5, 6]
    .map((line) => 100 - line * step)
    .filter((value) => value >= floor);
  const present = SERIES.filter(({ key }) =>
    runs.some(({ measures: measured }) => typeof measured[key] === 'number'),
  );
  const day = (iso) =>
    new Date(iso).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
    });
  return html`
    <ul class="legend">
      ${present.map(
        ({ name, slot }) =>
          html`<li><span class="key series-${slot}"></span>${name}</li>`,
      )}
    </ul>
    <div class="scroll">
      <svg
        class="trend"
        viewBox="0 0 ${width} ${height}"
        role="img"
        aria-label="The three measures over the last ${runs.length} runs; the table below has the same numbers."
        data-trend="${JSON.stringify(
          runs.map((run, index) => ({
            x: x(index),
            title: `${moment(run.startedAt)}, ${run.commit?.slice(0, 7)}`,
            values: present
              .filter(({ key }) => typeof run.measures[key] === 'number')
              .map(({ key, name, slot }) => ({
                name,
                slot,
                value: percent(run.measures[key]),
              })),
          })),
        )}"
      >
        ${levels.map(
          (value) =>
            html`<line
                class="gridline"
                x1="${left}"
                x2="${width - right}"
                y1="${y(value)}"
                y2="${y(value)}"
              />
              <text x="${left - 8}" y="${y(value) + 4}" text-anchor="end">
                ${value}%
              </text>`,
        )}
        <text x="${left}" y="${height - 6}">${day(runs[0].startedAt)}</text>
        <text x="${width - right}" y="${height - 6}" text-anchor="end">
          ${day(runs[runs.length - 1].startedAt)}
        </text>
        ${present.map(({ key, slot }) => {
          const points = runs.flatMap((run, index) =>
            typeof run.measures[key] === 'number'
              ? [[x(index), y(run.measures[key])]]
              : [],
          );
          const [lastX, lastY] = points[points.length - 1];
          return html`<polyline
              class="line series-${slot}"
              points="${points.map((point) => point.join()).join(' ')}"
            /><circle
              class="dot series-${slot}"
              cx="${lastX}"
              cy="${lastY}"
              r="5"
            />`;
        })}
        <line class="crosshair" y1="${top}" y2="${height - bottom}" />
      </svg>
    </div>
    <details>
      <summary>The same numbers as a table</summary>
      <div class="scroll tall">
        <table class="files">
          <thead>
            <tr>
              <th scope="col">Run</th>
              <th scope="col">Commit</th>
              ${SERIES.map(
                ({ name }) => html`<th scope="col" class="figure">${name}</th>`,
              )}
              <th scope="col" class="figure">Passed</th>
              <th scope="col" class="figure">Failed</th>
              <th scope="col" class="figure">Flaky</th>
              <th scope="col" class="figure">Known bugs</th>
              <th scope="col" class="figure">Test time</th>
            </tr>
          </thead>
          <tbody>
            ${[...history].reverse().map(
              (run) =>
                html`<tr>
                  <th scope="row">${moment(run.startedAt)}</th>
                  <td>${run.commit?.slice(0, 7)}</td>
                  ${SERIES.map(
                    ({ key }) =>
                      html`<td class="figure">
                        ${typeof run.measures[key] === 'number'
                          ? percent(run.measures[key])
                          : '–'}
                      </td>`,
                  )}
                  <td class="figure">${number(run.passed)}</td>
                  <td class="figure">${number(run.failed)}</td>
                  <td class="figure">${number(run.flaky)}</td>
                  <td class="figure">${number(run.knownBugs)}</td>
                  <td class="figure">
                    ${run.seconds ? duration(run.seconds) : '–'}
                  </td>
                </tr>`,
            )}
          </tbody>
        </table>
      </div>
    </details>
  `;
}

const limitList = ({ limits }) =>
  html`<dl class="limits">
    ${limits.map(
      ({ what, why }) =>
        html`<dt>${what}</dt>
          <dd>${prose(why)}</dd>`,
    )}
  </dl>`;

/** The outcome in a few lines of Markdown, for the page of a run in CI. */
export function brief(summary) {
  const { problems, entry, mutation } = summary;
  const measured = [
    ...(summary.tests.length
      ? [
          ['Lines', entry.measures.lines],
          ['Branches', entry.measures.branches],
          ['Functions', entry.measures.functions],
          ['Cases of the matrix', entry.measures.matrix],
        ]
      : []),
    ...(mutation ? [['Faults caught', mutation.score]] : []),
  ];
  const row = (cells) => `| ${cells.join(' | ')} |`;
  const outcomes = ['passed', 'failed', 'flaky', 'skipped'].map(
    (state) => `${number(entry[state])} ${state}`,
  );
  return [
    `### ${problems.length ? '✕' : '✓'} ${verdictOf(summary)}`,
    [
      row(measured.map(([name]) => name)),
      row(measured.map(() => '---')),
      row(measured.map(([, value]) => percent(value))),
    ].join('\n'),
    ...(summary.tests.length
      ? [`${outcomes.join(', ')}, in ${duration(entry.seconds)}.`]
      : []),
    problems.map((problem) => `- ${problem.split('\n')[0]}`).join('\n'),
    'The dashboard, among the artifacts of this run, shows everything else.',
  ]
    .filter(Boolean)
    .join('\n\n')
    .concat('\n');
}

export function page(summary) {
  return escape(
    html`${new Html('<!DOCTYPE html>')}
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Botticelli, end-to-end tests</title>
          <style>
            ${new Html(asset('page.css'))}
          </style>
        </head>
        <body>
          <main>
            ${header(summary)} ${measures(summary)} ${counts(summary)}
            ${section(
              'attention',
              'Needs attention',
              'Tests that failed, passed only when tried again, or did not run.',
              attention(summary),
            )}
            ${section(
              'bugs',
              'Known bugs',
              'Tests found these in the app. The expectation that fails stays in the test, marked, until a fix makes it pass.',
              knownBugs(summary),
            )}
            ${section(
              'personas',
              'Personas and scenarios',
              'Who took part in the interviews, and in which ones.',
              personaGrid(summary),
            )}
            ${section(
              'matrix',
              'What has to work',
              'Each row has a normal case and edge cases. A case counts only if every test that checks its outcome passed, wherever it ran.',
              matrixTable(summary),
            )}
            ${section(
              'coverage',
              'Code that did not run',
              'Counted in the TypeScript of src/, without the unit tests and what only they use, from the end-to-end and the unit tests together.',
              coverageTable(summary),
            )}
            ${section(
              'mutation',
              'Faults that the tests missed',
              'Small faults are put into the core logic one at a time. A fault that no test notices is listed here.',
              mutationTable(summary),
            )}
            ${section('times', 'Slowest tests', null, runTimes(summary))}
            ${section('trend', 'Earlier runs', null, trend(summary))}
            ${section(
              'limits',
              'What this suite does not test',
              null,
              limitList(summary),
            )}
          </main>
          <div id="tip" role="status" hidden></div>
          <script>
            ${new Html(asset('page.js'))};
          </script>
        </body>
      </html> `,
  );
}
