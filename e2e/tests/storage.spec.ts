// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'fs';
import path from 'path';

import type { App } from '../app/app';
import {
  doneButton,
  enter,
  messageBox,
  rate,
  reply,
  storedExchanges,
  storedInteractions,
} from '../app/chat';
import type { Row } from '../app/database';
import { idOf, on } from '../app/earlier';
import { make } from '../app/make';
import { fromRowMenu, listRow } from '../app/pages';
import { FULL, ask, onFullDisk, prepare, refuse } from '../app/prepare';
import { RESEARCHER, goTo, interactionLink, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { CLOCKS_MS } from '../checks/interview';
import { oneInteraction } from '../experiments/plan';
import { covers } from '../matrix/matrix';
import { fixedQuestion } from '../model/simulatedModel';

/** What the app keeps, what it deletes, and what happens if it cannot. */

/** The rows without those that belong to these Interactions. */
function without(
  rows: Record<string, Row[]>,
  interactions: Set<unknown>,
): Record<string, Row[]> {
  const ids = (list: Row[]): Set<unknown> => new Set(list.map(({ id }) => id));
  const exchanges = ids(
    rows.exchange.filter(({ interactionId }) =>
      interactions.has(interactionId),
    ),
  );
  const messages = ids(
    rows.message.filter(({ exchangeId }) => exchanges.has(exchangeId)),
  );
  return {
    ...rows,
    interaction: rows.interaction.filter(({ id }) => !interactions.has(id)),
    exchange: rows.exchange.filter(({ id }) => !exchanges.has(id)),
    exchange_triggers_trigger: rows.exchange_triggers_trigger.filter(
      ({ exchangeId }) => !exchanges.has(exchangeId),
    ),
    message: rows.message.filter(({ id }) => !messages.has(id)),
    event: rows.event.filter(({ messageId }) => !messages.has(messageId)),
    audio: rows.audio.filter(({ exchangeId }) => !exchanges.has(exchangeId)),
  };
}

test.describe('with interviews in two Experiments', () => {
  test.use(on('june-2025'));
  // the researcher of this database had chosen French
  test.beforeEach(({ app }) =>
    app.database.change("UPDATE setting SET language = 'en'"),
  );

  test(
    'an Experiment is deleted with its interviews, and nothing else',
    {
      annotation: covers(
        'storage/deleting/experiment',
        'storage/deleting/erased',
      ),
    },
    async ({ app }) => {
      // the other one shares everything it can
      await make.experiment(app, 'Another walk', {
        interactionTemplates: [idOf(31)],
        participants: [idOf(3), idOf(4)],
      });
      const before = await app.database.everything();
      expect(before.interaction).toHaveLength(4);

      await signIn(app);
      await goTo(app, '/experiments');
      await fromRowMenu(app, 'A walk around the lake', 'Delete');
      await expect(listRow(app, 'A walk around the lake')).toBeHidden();
      await expect(listRow(app, 'Another walk')).toBeVisible();

      const isIts = ({ experimentId }: Row): boolean =>
        experimentId === idOf(41);
      const left = without(
        before,
        new Set(before.interaction.filter(isIts).map(({ id }) => id)),
      );
      expect(await app.database.everything()).toEqual({
        ...left,
        experiment: left.experiment.filter(({ id }) => id !== idOf(41)),
        experiment_interaction_template:
          left.experiment_interaction_template.filter((row) => !isIts(row)),
        experiment_participants_agent:
          left.experiment_participants_agent.filter((row) => !isIts(row)),
      });

      await app.close();
      const file = path.join(app.userData, 'database.sqlite');
      expect(fs.readFileSync(file).includes('by the reeds')).toBe(false);
    },
  );

  test(
    'a Simulation is deleted with its Interactions, and nothing else',
    { annotation: covers('storage/deleting/simulation') },
    async ({ app }) => {
      const simulated = await make.artificialParticipant(app, 'Simulated');
      const goes = await make.simulation(app, 'Goes', {
        interactionTemplates: [idOf(31)],
        participants: [simulated],
      });
      const before = await app.database.everything();
      const isIts = ({ simulationId }: Row): boolean => simulationId === goes;
      expect(before.interaction.filter(isIts)).toHaveLength(1);

      await signIn(app);
      await goTo(app, '/simulations');
      await fromRowMenu(app, 'Goes', 'Delete');
      await expect(listRow(app, 'Goes')).toBeHidden();
      await expect(listRow(app, 'A trial run')).toBeVisible();

      const left = without(
        before,
        new Set(before.interaction.filter(isIts).map(({ id }) => id)),
      );
      expect(await app.database.everything()).toEqual({
        ...left,
        simulation: left.simulation.filter(({ id }) => id !== goes),
        simulation_interaction_template:
          left.simulation_interaction_template.filter((row) => !isIts(row)),
        simulation_participants_agent:
          left.simulation_participants_agent.filter((row) => !isIts(row)),
      });
    },
  );
});

test(
  'a reply or a rating that cannot be stored is not lost',
  {
    annotation: covers(
      'storage/failures/reply',
      'storage/failures/rating',
      'privacy/log/failures',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(
      app,
      oneInteraction(
        { cue: 'What did you see?', replies: 1 },
        { cue: 'How much?', inputType: 'scale' },
      ),
    );
    await enter(app, prepared);
    // what SQLite says when the disk is full
    const fill = (): Promise<unknown> =>
      app.database.change(
        `CREATE TRIGGER full BEFORE INSERT ON message
          BEGIN SELECT RAISE(ABORT, 'database or disk is full'); END`,
      );
    const makeRoom = (): Promise<unknown> =>
      app.database.change('DROP TRIGGER full');
    const alert = page.getByText('Your message could not be saved.');

    await fill();
    await messageBox(app).pressSequentially('a heron');
    await page.keyboard.press('Enter');
    await expect(alert).toBeVisible();
    await expect(messageBox(app)).toHaveValue('a heron');
    expect(app.log).toContain('database or disk is full');
    expect(app.log).not.toContain('a heron');
    // the model is not asked about a reply that is not there
    expect(app.model.calls).toEqual([]);

    // once there is room again, the interview goes on, and every key is there
    await makeRoom();
    await page.keyboard.press('Enter');
    await expect(alert).toBeHidden();
    await expect
      .poll(async () => (await storedExchanges(app))[0].messages)
      .toMatchObject([
        { content: 'What did you see?' },
        { content: 'a heron' },
        { role: 'interviewer' },
      ]);
    await expect
      .poll(() => app.database.all('SELECT key FROM event ORDER BY timestamp'))
      .toEqual([...'a heron', 'Enter', 'Enter'].map((key) => ({ key })));

    // the same with a rating
    await doneButton(app).click();
    await expect(page.getByText('How much?')).toBeVisible();
    await fill();
    await rate(app, 5);
    await expect(alert).toBeVisible();
    await expect(page.getByRole('radio', { name: '5' })).toBeChecked();
    await makeRoom();
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect
      .poll(async () => (await storedExchanges(app))[1])
      .toMatchObject({
        completed: true,
        messages: [{ content: 'How much?' }, { content: '5' }],
      });
  },
);

test(
  'what cannot be started, loaded or ended says so, and can be tried again',
  {
    annotation: covers(
      'storage/failures/start',
      'storage/failures/messages',
      'storage/failures/done',
    ),
  },
  async ({ app }) => {
    const { page } = app;
    const cue = 'What did you see?';
    const prepared = await prepare(
      app,
      oneInteraction({ cue, replies: 1 }, { cue: 'The second cue.' }),
    );
    const [{ name: participant }] = prepared.participants;
    const [{ name }] = prepared.protocol.interactions;
    await (await interactionLink(app, participant, name, 'Start')).click();
    const start = page.getByRole('button', { name: 'Start' });
    const tryAgain = page.getByRole('button', { name: 'Try again' });
    const problem = page.getByText('That did not work. Try again,');
    await onFullDisk(app, 'interaction', async () => {
      await start.click();
      await expect(problem).toBeVisible();
    });

    const read = await refuse(app, 'messages:get', FULL, true);
    await start.click();
    const unread = page.getByText('The messages could not be loaded.');
    await expect(unread).toBeVisible();
    await expect(problem).toBeHidden();
    await read();
    await tryAgain.click();
    await expect(page.getByText(cue)).toBeVisible();
    await expect(unread).toBeHidden();

    await reply(app, 'a heron');
    await onFullDisk(app, 'exchange', async () => {
      await doneButton(app).click();
      await expect(problem).toBeVisible();
    });
    await tryAgain.click();
    await expect(page.getByText('The second cue.')).toBeVisible();
    await expect(problem).toBeHidden();
  },
);

test(
  'two replies that cannot be stored come back in their order',
  { annotation: covers('storage/failures/two') },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(
      app,
      oneInteraction(
        { cue: 'What did you see?', replies: 1 },
        { cue: 'How much?', inputType: 'scale' },
      ),
    );
    await enter(app, prepared);
    await onFullDisk(app, 'message', async () => {
      // the second one is sent before the first one is refused
      await app.slowDisk(500);
      for (const text of ['a heron', 'a boat']) {
        await messageBox(app).fill(text);
        await page.keyboard.press('Enter');
      }
      await expect(messageBox(app)).toHaveValue('a heron\na boat');
      await app.slowDisk(0);
    });
    await page.keyboard.press('Enter');
    await doneButton(app).click();

    await expect(page.getByText('How much?')).toBeVisible();
    await onFullDisk(app, 'message', async () => {
      await app.slowDisk(500);
      await rate(app, 5);
      await rate(app, 3);
      await expect(page.getByRole('radio', { name: '3' })).toBeChecked();
      await app.slowDisk(0);
    });
  },
);

test(
  'an Exchange that cannot be deleted stays in its interview',
  { annotation: covers('channels/exchange:delete:one/disk-full') },
  async ({ app }) => {
    await prepare(app, oneInteraction({}, {}));
    const [{ id }] = await app.database.all(
      'SELECT currentExchange AS id FROM interaction',
    );
    await app.database.change(
      `CREATE TRIGGER full BEFORE DELETE ON exchange
         BEGIN SELECT RAISE(ABORT, '${FULL}'); END`,
    );
    const before = await app.database.everything();
    expect(await app.request('exchange:delete:one', { id })).toEqual({
      requestFailed: expect.stringContaining(FULL),
    });
    expect(await app.database.everything()).toEqual(before);
  },
);

test(
  'a recording that was linked to another interview does not keep that one',
  { annotation: covers('storage/deleting/linked') },
  async ({ app }) => {
    await prepare(app, oneInteraction({}, {}));
    const [first, second] = await app.database.all(
      'SELECT id FROM exchange ORDER BY "order"',
    );
    await app.database.change(
      `INSERT INTO message (id, content, exchangeId)
         VALUES ('a-reply', 'a heron', ?)`,
      first.id,
    );
    await app.database.change(
      `INSERT INTO audio (id, transcription, blobPath, exchangeId, messageId)
         VALUES ('a-recording', '', '', ?, 'a-reply')`,
      second.id,
    );
    await ask(app, 'exchange:delete:one', { id: first.id });
    expect(
      await app.database.all(`SELECT id FROM message WHERE id = 'a-reply'`),
    ).toEqual([]);
    expect(
      await app.database.all('SELECT id, exchangeId, messageId FROM audio'),
    ).toEqual([{ id: 'a-recording', exchangeId: second.id, messageId: null }]);
  },
);

test(
  'an interview that goes on after the disk was full is stored for good',
  { annotation: covers('storage/failures/full-disk') },
  async ({ app }) => {
    const { page } = app;
    const cue = 'What did you see?';
    const prepared = await prepare(app, oneInteraction({ cue, replies: 2 }));
    await enter(app, prepared);
    // SQLite itself finds the disk full, and gives up the whole transaction
    const long = 'a heron '.repeat(1_000).trim();
    await app.fullDisk(true);
    await messageBox(app).fill(long);
    await page.keyboard.press('Enter');
    await expect(
      page.getByText('Your message could not be saved.'),
    ).toBeVisible();
    await expect(messageBox(app)).toHaveValue(long);
    await app.fullDisk(false);
    // another change begins, and is taken back
    await expect(
      ask(app, 'experiment:participants:add', {
        experimentId: prepared.id,
        participants: ['nobody'],
        email: RESEARCHER,
      }),
    ).rejects.toThrow('Some participants were not found.');

    await page.keyboard.press('Enter');
    await expect(page.getByText(fixedQuestion(1))).toBeVisible();
    await reply(app, 'a boat');
    await doneButton(app).click();
    await expect(page.getByText('Thank you for the talk.')).toBeVisible();
    await app.close();
    const [interaction] = await storedInteractions(app);
    expect(interaction.completed).toBe(true);
    expect(
      interaction.exchanges[0].messages.map(({ content }) => content),
    ).toEqual([cue, long, fixedQuestion(1), 'a boat', fixedQuestion(2)]);
  },
);

test(
  'what somebody does while their reply is being refused is not lost either',
  { annotation: covers('storage/failures/meanwhile') },
  async ({ app }) => {
    const { page } = app;
    const prepared = await prepare(
      app,
      oneInteraction(
        { cue: 'What did you see?', replies: 1 },
        { cue: 'How much?', inputType: 'scale' },
      ),
    );
    await enter(app, prepared);
    const alert = page.getByText('Your message could not be saved.');
    const messages = async (nth: number): Promise<string[]> =>
      (await storedExchanges(app))[nth].messages.map(({ content }) => content);

    await onFullDisk(app, 'message', async () => {
      await app.slowDisk(500);
      await messageBox(app).pressSequentially('a heron');
      await page.keyboard.press('Enter');
      await messageBox(app).pressSequentially('and a boat');
      await expect(alert).toBeVisible();
      await expect(messageBox(app)).toHaveValue('a heron\nand a boat');
      await app.slowDisk(0);
    });
    await page.keyboard.press('Enter');
    await expect
      .poll(() => messages(0))
      .toEqual([
        'What did you see?',
        'a heron\nand a boat',
        expect.any(String),
      ]);
    // every key once, those of the refused reply first
    const written = [...'a heron', 'Enter', ...'and a boat', 'Enter'];
    await expect
      .poll(() => app.database.all('SELECT key FROM event ORDER BY timestamp'))
      .toEqual(written.map((key) => ({ key })));

    await doneButton(app).click();
    await expect(page.getByText('How much?')).toBeVisible();
    await onFullDisk(app, 'message', async () => {
      await app.slowDisk(500);
      await rate(app, 5);
      await page.getByRole('radio', { name: '3' }).check();
      await expect(alert).toBeVisible();
      await app.slowDisk(0);
    });
    await expect(page.getByRole('radio', { name: '3' })).toBeChecked();
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect.poll(() => messages(1)).toEqual(['How much?', '3']);
  },
);

test(
  'a refused reply is not lost if a key is pressed just as it comes back',
  { annotation: covers('storage/failures/same-moment') },
  async ({ app }) => {
    const { page } = app;
    await enter(app, await prepare(app, oneInteraction({ cue: 'Hello!' })));
    // begins the next reply as soon as the first one is sent, and goes on when
    // that one is refused, before the browser can draw the page again
    await page.evaluate(() => {
      const write = (text: string): void => {
        for (const key of text) {
          document.activeElement?.dispatchEvent(
            new KeyboardEvent('keydown', { key, bubbles: true }),
          );
          document.execCommand('insertText', false, key);
        }
      };
      const begin = ({ key }: KeyboardEvent): void => {
        if (key !== 'Enter') return;
        window.removeEventListener('keydown', begin);
        queueMicrotask(() => write('and a '));
      };
      window.addEventListener('keydown', begin);
      const observer = new MutationObserver(async () => {
        if (!document.body.innerText.includes('could not be saved')) return;
        observer.disconnect();
        for (let turn = 0; turn < 100; turn += 1) await null;
        write('boat');
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    await onFullDisk(app, 'message', async () => {
      await messageBox(app).pressSequentially('a heron');
      await page.keyboard.press('Enter');
      await expect(messageBox(app)).toHaveValue(/and a boat$/);
      await expect(messageBox(app)).toHaveValue('a heron\nand a boat');
    });
    await page.keyboard.press('Enter');
    const written = [...'a heron', 'Enter', ...'and a boat', 'Enter'];
    await expect
      .poll(() => app.database.all('SELECT key FROM event ORDER BY rowid'))
      .toEqual(written.map((key) => ({ key })));
  },
);

test.describe('on a slow disk', () => {
  const [cue, seen, question] = ['Hello!', 'a heron', fixedQuestion(1)];
  const stored = async (app: App): Promise<string[]> =>
    (await storedExchanges(app))[0].messages.map(({ content }) => content);

  test.beforeEach(async ({ app }) => {
    await enter(app, await prepare(app, oneInteraction({ cue, replies: 2 })));
    await app.settle();
    await app.slowDisk(500);
  });

  test(
    'what is on the screen has been stored',
    { annotation: covers('storage/failures/slow-disk') },
    async ({ app }) => {
      await messageBox(app).pressSequentially(seen);
      await app.page.keyboard.press('Enter');
      await expect(app.page.getByText(question)).toBeVisible();
      expect(await stored(app)).toEqual([cue, seen, question]);
    },
  );

  test(
    'an Interaction that is over has been stored as such',
    { annotation: covers('storage/failures/slow-disk') },
    async ({ app }) => {
      const { page } = app;
      await reply(app, seen);
      // that was one key press, Enter; from here on, storing takes longer
      // than the participant needs to go on
      await expect
        .poll(() => app.database.all('SELECT key FROM event'))
        .toHaveLength(1);
      await app.slowDisk(2_000);
      await messageBox(app).pressSequentially('a boat');
      await page.keyboard.press('Enter');
      await doneButton(app).click();
      await expect(page.getByText('Thank you for the talk.')).toBeVisible();
      expect(await storedInteractions(app)).toMatchObject([
        { completed: true },
      ]);
    },
  );

  test(
    'a Question stays if the key presses before it cannot be stored',
    { annotation: covers('storage/failures/key-presses') },
    async ({ app }) => {
      const reason = 'database or disk is full';
      await app.database.change(
        `CREATE TRIGGER full BEFORE INSERT ON event
          BEGIN SELECT RAISE(ABORT, '${reason}'); END`,
      );
      await messageBox(app).pressSequentially(seen);
      await app.page.keyboard.press('Enter');
      await expect(app.page.getByText(question)).toBeVisible();
      await expect
        .poll(() => [app.log, ...app.noted().uncaught].join())
        .toContain(reason);
      await app.takeErrors();
      expect(await stored(app)).toEqual([cue, seen, question]);
    },
  );
});

test(
  'quitting the app while it is storing something',
  { annotation: covers('storage/failures/quit') },
  async ({ app }) => {
    await signIn(app);
    // each participant keeps SQLite at work for a while
    await app.database.change(
      `CREATE TABLE number AS WITH RECURSIVE counted(n) AS
        (SELECT 1 UNION ALL SELECT n + 1 FROM counted WHERE n < 4000)
        SELECT n FROM counted`,
    );
    await app.database.change(
      `CREATE TRIGGER slow BEFORE INSERT ON agent BEGIN
        SELECT count(*) FROM number a, number b WHERE a.n < b.n; END`,
    );
    const names = ['Robin', 'Kim', 'Sam'];
    const [first, ...others] = names.map((name) =>
      ask(app, 'agent:human:participant:post:one', {
        email: RESEARCHER,
        name,
        description: '',
        modelInstructions: '',
      }),
    );
    await first;
    await Promise.all([app.close(), Promise.allSettled(others)]);
    // the window is gone, so there is nobody to answer any more
    for (const error of await app.takeErrors()) {
      expect(error).toContain('Object has been destroyed');
    }
    expect(
      await app.database.all('SELECT name FROM agent ORDER BY rowid'),
    ).toEqual(names.map((name) => ({ name })));
  },
);

test(
  'quitting the app when its database cannot be closed',
  { annotation: covers('storage/failures/quit') },
  async ({ app }) => {
    await app.electron.evaluate(() => {
      const { appRequire } = (
        globalThis as unknown as {
          __botticelliE2E: { appRequire: NodeRequire };
        }
      ).__botticelliE2E;
      const { Database } = appRequire('sqlite3');
      Database.prototype.close = (done: (error: Error) => void): void =>
        done(new Error('SQLITE_BUSY: unable to close'));
    });
    await expect(app.close()).rejects.toThrow('the app did not end well: 1');
    expect(app.log).toContain('SQLITE_BUSY: unable to close');
  },
);

test(
  'key presses have the right time after the computer has slept',
  { annotation: covers('storage/key-presses/after-sleep') },
  async ({ app }) => {
    const prepared = await prepare(
      app,
      oneInteraction({ cue: 'What did you see?', replies: 2 }),
    );
    await enter(app, prepared);
    // while a computer sleeps, the clock goes on and the page's timer does not
    const AN_HOUR = 3_600_000;
    await app.page.evaluate((slept) => {
      const now = Date.now;
      Date.now = (): number => now() + slept;
    }, AN_HOUR);
    const from = Date.now() + AN_HOUR;
    await messageBox(app).pressSequentially('a heron');
    await app.page.keyboard.press('Enter');
    const until = Date.now() + AN_HOUR;
    await expect(messageBox(app)).toHaveValue('');
    await expect
      .poll(async () => (await app.database.all('SELECT * FROM event')).length)
      .toBe('a heron'.length + 1);
    const times = (
      await app.database.all<{ timeOrigin: number; timestamp: number }>(
        'SELECT * FROM event',
      )
    ).map(({ timeOrigin, timestamp }) => timeOrigin + timestamp);
    expect(Math.min(...times)).toBeGreaterThan(from - CLOCKS_MS);
    expect(Math.max(...times)).toBeLessThan(until + CLOCKS_MS);
  },
);
