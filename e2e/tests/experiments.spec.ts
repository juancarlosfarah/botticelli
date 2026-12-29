// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator } from '@playwright/test';

import { type HeldInteraction, holdInteraction } from '../app/interview';
import { make } from '../app/make';
import { field, main, save, shown } from '../app/pages';
import { FULL, ask, onFullDisk, prepare } from '../app/prepare';
import {
  RESEARCHER,
  addParticipants,
  goTo,
  interactionLink,
  participantRow,
} from '../app/screens';
import { expect, test } from '../app/test';
import { expectPrompts, expectSession } from '../checks/interview';
import { sessionsInDatabase } from '../checks/sessions';
import { oneInteraction } from '../experiments/plan';
import { covers } from '../matrix/matrix';
import { STUDY_PERSONAS } from '../personas/personas';

const TWO_INTERVIEWS = {
  prompt: 'They have walked twice.',
  interactions: [
    { name: 'First walk', exchanges: [{ name: 'Morning', replies: 1 }] },
    {
      name: 'Second walk',
      prompt: 'Compare it with the first walk.',
      exchanges: [
        { name: 'Noon', replies: 1 },
        { name: 'Night', replies: 1, inputType: 'scale' as const },
      ],
    },
  ],
};

test(
  'several participants: each has their own prompt, progress and conversation',
  {
    annotation: covers(
      'paper/m11/normal',
      'screens/experiments-page/participants',
      'screens/experiments-page/progress',
      'interview/interaction/several-participants',
      'prompts/layers/each-participant',
    ),
  },
  async ({ app }) => {
    test.setTimeout(3 * 60_000);
    const [brief, typical] = STUDY_PERSONAS;
    const first = { name: 'Robin Example', prompt: 'Robin walks slowly.' };
    const second = { name: 'Kim Example', prompt: 'Kim runs.' };
    const third = { name: 'Alex Example' };
    const { protocol } = await prepare(app, TWO_INTERVIEWS, [
      first,
      second,
      third,
    ]);
    const [walk, again] = protocol.interactions;

    // one after the other, and in between
    const robin: HeldInteraction[] = [];
    const kim: HeldInteraction[] = [];
    robin.push(await holdInteraction(app, brief, first, walk));
    kim.push(await holdInteraction(app, typical, second, walk));
    kim.push(await holdInteraction(app, typical, second, again));
    await expect(
      await interactionLink(app, first.name, again.name, 'Start'),
    ).toBeVisible();
    robin.push(await holdInteraction(app, brief, first, again));

    expectPrompts(protocol, first, robin);
    expectPrompts(protocol, second, kim);
    const sessions = await sessionsInDatabase(app.database);
    const of = (name: string): (typeof sessions)[0] | undefined =>
      sessions.find(({ participant }) => participant === name);
    expectSession(protocol, first, robin, of(first.name));
    expectSession(protocol, second, kim, of(second.name));

    // the third one has not begun
    for (const { started, exchanges } of of(third.name)?.interactions ?? []) {
      expect(started).toBe(false);
      for (const exchange of exchanges) {
        expect(exchange).toMatchObject({ started: false, completed: false });
        expect(exchange.messages).toHaveLength(1);
      }
    }

    // the table says how far everyone is
    const text = async (name: string): Promise<string[]> =>
      (await participantRow(app, name).innerText())
        .split(/[\n\t]+/)
        .map((part) => part.trim())
        .filter(Boolean);
    for (const { name } of [first, second]) {
      await expect
        .poll(() => text(name))
        .toEqual([name, 'Morning ✓', 'View', 'Noon ✓', 'Night ✓', 'View']);
    }
    expect(await text(third.name)).toEqual([
      third.name,
      'Morning',
      'Start',
      'View',
      'Noon',
      'Night',
      'Start',
      'View',
    ]);
  },
);

test(
  'the table of an Experiment stays while its new name is being stored',
  { annotation: covers('screens/experiments-page/edited') },
  async ({ app }) => {
    const { id, participants } = await prepare(app, oneInteraction({}));
    const row = participantRow(app, participants[0].name);
    await expect(row).toBeVisible();
    await goTo(app, `/experiments/${id}/edit`);
    await field(app, 'Name').fill('Another name');

    // its page is there before the name has been stored
    await app.slowDisk(2_000);
    await save(app);
    await goTo(app, `/experiments/${id}`);
    await expect(row).toBeVisible();
    await expect(shown(app, 'Name')).toHaveText('Another name');
    await expect(row).toBeVisible();
  },
);

test(
  'participants join later, once each',
  { annotation: covers('screens/experiments-page/add-participants') },
  async ({ app }) => {
    const { id } = await prepare(app, TWO_INTERVIEWS, []);
    await expect(main(app)).toContainText('There are no participants yet.');
    await main(app).getByRole('link', { name: 'Create a participant' }).click();
    await expect(app.page).toHaveURL(/#\/agents\/human\/participants\/new$/);

    for (const name of ['Robin Example', 'Kim Example', 'Alex Example']) {
      await ask(app, 'agent:human:participant:post:one', {
        email: RESEARCHER,
        name,
        description: '',
        modelInstructions: '',
      });
    }
    await goTo(app, '/home');
    await goTo(app, `/experiments/${id}`);
    await addParticipants(app, ['Kim Example']);
    const options = async (): Promise<string[]> => {
      await app.page
        .getByRole('combobox', { name: 'Participants to add' })
        .click();
      const names = await app.page.getByRole('option').allInnerTexts();
      await app.page.keyboard.press('Escape');
      return names.sort();
    };
    expect(await options()).toEqual(['Alex Example', 'Robin Example']);
    await addParticipants(app, ['Alex Example', 'Robin Example']);
    await expect(main(app)).toContainText(
      'Every participant is in this Experiment.',
    );

    // each has their own copy of both Interactions, with the cues in place
    const copies = await app.database.all(
      `SELECT agent.name, interaction."order", interaction.name AS interaction,
              count(message.id) AS cues
         FROM interaction
         JOIN agent ON agent.id = interaction.participantId
         JOIN exchange ON exchange.interactionId = interaction.id
         JOIN message ON message.exchangeId = exchange.id
        GROUP BY interaction.id
        ORDER BY agent.name, interaction."order"`,
    );
    expect(copies).toEqual(
      ['Alex Example', 'Kim Example', 'Robin Example'].flatMap((name) => [
        { name, order: 0, interaction: 'First walk', cues: 1 },
        { name, order: 1, interaction: 'Second walk', cues: 2 },
      ]),
    );
  },
);

test(
  'participants that could not be added: the page says why, and one can try again',
  { annotation: covers('screens/experiments-page/not-added') },
  async ({ app }) => {
    // an earlier version did not ask for a name
    const nameless = await make.participant(app, 'Nobody');
    await app.database.change(`UPDATE agent SET name = ''`);
    await prepare(app, TWO_INTERVIEWS, []);
    const add = main(app).getByRole('button', { name: 'Add', exact: true });
    await app.page
      .getByRole('combobox', { name: 'Participants to add' })
      .click();
    await app.page.getByRole('option', { name: nameless }).click();
    await app.page.keyboard.press('Escape');
    const problem = main(app).getByRole('alert').filter({ hasText: FULL });
    await onFullDisk(app, 'exchange', async () => {
      await add.click();
      await expect(problem).toBeVisible();
    });
    // nothing is left of the attempt
    for (const table of ['interaction', 'exchange', 'message']) {
      expect(await app.database.all(`SELECT * FROM ${table}`)).toEqual([]);
    }
    await add.click();
    await expect(problem).toBeHidden();
    await expect(main(app)).toContainText(
      'Every participant is in this Experiment.',
    );
    expect(
      await app.database.all('SELECT DISTINCT participantId FROM interaction'),
    ).toEqual([{ participantId: nameless }]);
  },
);

test(
  'after an Interaction is deleted, the others stay under their headings',
  {
    annotation: covers(
      'screens/experiments-page/deleted-interaction',
      'screens/experiments-page/nameless',
    ),
  },
  async ({ app }) => {
    const [robin, kim] = ['Robin Example', 'Kim Example'];
    const { id } = await prepare(
      app,
      TWO_INTERVIEWS,
      [robin, kim].map((name) => ({ name })),
    );
    const columns = (name: string): Locator =>
      participantRow(app, name).locator(':scope > td');
    const walk = /^Morning\s*StartView$/;
    const again = /^Noon\s*Night\s*StartView$/;
    for (const name of [robin, kim]) {
      await expect(columns(name)).toHaveText([name, walk, again]);
    }
    await goTo(app, '/interactions');
    const row = main(app)
      .locator('tbody > tr')
      .filter({ hasText: 'First walk' })
      .filter({ hasText: robin });
    await row.getByRole('button').last().click();
    await app.page.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(row).toBeHidden();
    await goTo(app, `/experiments/${id}`);
    await expect(columns(robin)).toHaveText([robin, '', again]);
    await expect(columns(kim)).toHaveText([kim, walk, again]);

    // an Interaction template needs no name
    await app.database.change("UPDATE interaction_template SET name = ''");
    await goTo(app, '/support');
    await goTo(app, `/experiments/${id}`);
    await expect(main(app).locator('thead th')).toHaveText(['Name', '—', '—']);
  },
);

test(
  'the researcher takes a participant to another Exchange',
  { annotation: covers('screens/experiments-page/current-exchange') },
  async ({ app }) => {
    const { protocol } = await prepare(
      app,
      oneInteraction(
        { name: 'One', cue: 'The first cue.', replies: 1 },
        { name: 'Two', cue: 'The second cue.', replies: 1 },
        { name: 'Three', cue: 'The third cue.', replies: 1 },
      ),
    );
    const { page } = app;
    const [{ name }] = protocol.interactions;
    const robin = 'Robin Example';
    const chip = (exchange: string): Locator =>
      participantRow(app, robin).getByRole('button', { name: exchange });
    const answerAndGo = async (): Promise<void> => {
      await page.getByPlaceholder('Type something here…').fill('Yes.');
      await page.keyboard.press('Enter');
      await page
        .getByRole('alert')
        .getByRole('button', { name: 'Done' })
        .click();
    };

    await chip('Two').click();
    await (await interactionLink(app, robin, name, 'Start')).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByText('The second cue.')).toBeVisible();
    await expect(page.getByText('The first cue.')).toBeHidden();
    await answerAndGo();
    await expect(page.getByText('The third cue.')).toBeVisible();

    // back to the one that was left out: the one after it is over already
    await page.getByRole('link', { name: 'Back' }).click();
    await chip('One').click();
    await (await interactionLink(app, robin, name, 'Resume')).click();
    await expect(page.getByText('The first cue.')).toBeVisible();
    await answerAndGo();
    await expect(page.getByText('The third cue.')).toBeVisible();
  },
);
