// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { App } from '../app/app';
import { doneButton, enter, reply } from '../app/chat';
import { make } from '../app/make';
import { type Prepared, ask, bring } from '../app/prepare';
import { RESEARCHER, goTo, participantRow, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import type { ExperimentPlan } from '../experiments/plan';
import { covers } from '../matrix/matrix';

/**
 * An Experiment as large as a study. If the rows that the app reads multiply
 * with the participants, a few of them show nothing, and with all of them its
 * page never opens.
 */
const NAMES = Array.from({ length: 28 }, (_, i) => `Participant ${i + 1}`);
const NEXT = NAMES[NAMES.length - 1];
const plan: ExperimentPlan = {
  interactions: Array.from({ length: 3 }, () => ({
    exchanges: Array.from({ length: 7 }, () => ({ replies: 1 })),
  })),
};

const count = async (app: App, from: string): Promise<number> => {
  const [{ rows }] = await app.database.all<{ rows: number }>(
    `SELECT count(*) AS rows FROM ${from}`,
  );
  return rows;
};
const ids = async (app: App, from: string): Promise<string[]> =>
  (await app.database.all<{ id: string }>(`SELECT id FROM ${from}`)).map(
    ({ id }) => id,
  );

let prepared: Prepared;
test.beforeEach(async ({ app }) => {
  prepared = await bring(
    app,
    plan,
    NAMES.map((name) => ({ name })),
  );
  // everybody has been interviewed, except for the last one
  await app.database.change(
    `INSERT INTO message (id, content, exchangeId, senderId)
     WITH number(n) AS (VALUES (1), (2), (3), (4), (5), (6))
     SELECT exchange.id || n, 'Message ' || n, exchange.id,
       iif(n % 2, participant.id, exchange.assistantId)
     FROM number, exchange
     JOIN interaction ON interaction.id = exchange.interactionId
     JOIN agent participant ON participant.id = interaction.participantId
     WHERE participant.name <> ?`,
    NEXT,
  );
});

/** A Simulation with the same Interactions and participants. */
const simulate = async (app: App): Promise<string> =>
  make.simulation(app, 'Simulation', {
    interactionTemplates: await ids(app, 'interaction_template'),
    participants: await ids(app, `agent WHERE type = 'HumanParticipant'`),
  });

test(
  'each list reads its entries once',
  { annotation: covers('storage/size/lists') },
  async ({ app }) => {
    await simulate(app);
    for (const [channel, table] of [
      ['experiment:get:many', 'experiment'],
      ['simulation:get:many', 'simulation'],
      ['interaction:get:many', 'interaction'],
      // this one shows how many messages there are
      ['exchanges:get:many', 'message'],
    ]) {
      await app.mostRows();
      await ask(app, channel, { email: RESEARCHER });
      expect(await app.mostRows(), channel).toBeLessThanOrEqual(
        await count(app, table),
      );
    }
  },
);

test(
  'the page of an Experiment or a Simulation opens with all participants',
  {
    annotation: covers('storage/size/experiment', 'storage/size/simulation'),
  },
  async ({ app }) => {
    const exchanges = await count(app, 'exchange');
    const simulation = await simulate(app);
    await signIn(app);
    await app.settle();
    for (const page of [
      `/experiments/${prepared.id}`,
      `/simulations/${simulation}`,
    ]) {
      await app.mostRows();
      await goTo(app, page);
      for (const name of [NAMES[0], NEXT]) {
        await expect(participantRow(app, name)).toContainText('Topic 3.7');
      }
      expect(await app.mostRows(), page).toBeLessThanOrEqual(exchanges);
    }
  },
);

test(
  'the next interview reads only what belongs to it',
  { annotation: covers('storage/size/interview') },
  async ({ app }) => {
    await signIn(app);
    await goTo(app, `/experiments/${prepared.id}`);
    await expect(participantRow(app, NEXT)).toBeVisible();
    await app.settle();
    await app.mostRows();
    await enter(app, prepared, { as: NEXT });
    await reply(app, 'a heron');
    await doneButton(app).click();
    await expect(app.page.getByText('on part 2 of the way')).toBeVisible();
    expect(await app.mostRows()).toBeLessThanOrEqual(
      await count(
        app,
        `message JOIN exchange ON exchange.id = message.exchangeId
          JOIN interaction ON interaction.id = exchange.interactionId
          JOIN agent ON agent.id = interaction.participantId
          WHERE agent.name = '${NEXT}'`,
      ),
    );
  },
);

test(
  'a new name needs nothing but the entry itself',
  { annotation: covers('storage/size/rename') },
  async ({ app }) => {
    for (const [channel, id] of [
      ['experiment:patch:one', prepared.id],
      ['simulation:patch:one', await simulate(app)],
      ['interaction:patch:one', (await ids(app, 'interaction'))[0]],
    ]) {
      await app.mostRows();
      await ask(app, channel, { id, name: 'Another name' });
      expect(await app.mostRows(), channel).toBe(1);
    }
  },
);

test(
  'the key presses of a reply are found without a look at all others',
  { annotation: covers('storage/size/key-presses') },
  async ({ app }) => {
    const steps = await app.database.all<{ detail: string }>(
      `EXPLAIN QUERY PLAN SELECT * FROM event WHERE messageId = 'a-reply'`,
    );
    expect(steps.map(({ detail }) => detail)).toEqual([
      expect.stringMatching(/^SEARCH event USING INDEX/),
    ]);
  },
);
