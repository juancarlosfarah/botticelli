// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { Row } from '../app/database';
import { type HeldInteraction, holdInteraction } from '../app/interview';
import { make } from '../app/make';
import {
  choose,
  cut,
  field,
  fromRowMenu,
  idFromAddress,
  listRow,
  main,
  save,
  shown,
} from '../app/pages';
import { type Prepared, prepare } from '../app/prepare';
import { goTo, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { expectSession } from '../checks/interview';
import { sessionsInDatabase } from '../checks/sessions';
import { covers, knownBug } from '../matrix/matrix';
import { STUDY_PERSONAS } from '../personas/personas';

const [persona] = STUDY_PERSONAS;
const WALK = {
  name: 'A walk',
  interactions: [
    {
      name: 'An interview with a rather long name',
      description: 'It is about <i>one</i> walk.',
      prompt: 'Be kind.',
      participantInstructions: 'Welcome.',
      exchanges: [
        {
          name: 'The way',
          description: 'About the way.',
          replies: 1,
          replyLimit: 2,
        },
        { name: 'The weather', inputType: 'scale' as const },
      ],
    },
  ],
};
const NOTHING = '00000000-0000-4000-8000-000000000000';

test(
  'the pages of an interview that was held',
  {
    annotation: covers(
      'screens/interactions/normal',
      'screens/interactions-page/normal',
      'screens/exchanges/normal',
      'screens/exchanges-page/normal',
    ),
  },
  async ({ app }) => {
    const { id, protocol, participants }: Prepared = await prepare(app, WALK);
    const [interaction] = protocol.interactions;
    const [robin] = participants;
    const held: HeldInteraction[] = [
      await holdInteraction(app, persona, robin, interaction),
    ];
    const [{ exchanges }] = held;

    await test.step('the list of Interactions and the page of one', async () => {
      await goTo(app, '/interactions');
      const row = listRow(app, cut(interaction.name));
      await expect(row).toContainText(robin.name);
      await row.getByRole('link', { name: 'View' }).click();
      await idFromAddress(app, '/interactions');
      await expect(shown(app, 'Name')).toHaveText(interaction.name);
      await expect(shown(app, 'Description')).toHaveText(
        WALK.interactions[0].description,
      );
      await expect(shown(app, 'Model Instructions')).toHaveText('Be kind.');
      await expect(shown(app, 'Participant Instructions')).toHaveText(
        'Welcome.',
      );
      await expect(main(app).locator('li a[href^="#/exchanges/"]')).toHaveText([
        'The way',
        'The weather',
      ]);
      await expect(
        shown(app, 'Experiment').getByRole('link', { name: 'A walk' }),
      ).toHaveAttribute('href', `#/experiments/${id}`);
      await main(app).getByRole('link', { name: 'The way' }).click();
    });

    await test.step('the page of an Exchange', async () => {
      await idFromAddress(app, '/exchanges');
      const [{ exchange, sent }] = exchanges;
      for (const [label, text] of Object.entries({
        Name: 'The way',
        Description: 'About the way.',
        Instructions: exchange.prompt,
        Assistant: exchange.interviewer.name,
        Participant: robin.name,
        Interaction: interaction.name,
        Order: '0',
        Type: 'Text',
        Trigger: '—',
        'Soft Limit': '1',
        'Hard Limit': '2',
      })) {
        await expect(shown(app, label), label).toHaveText(text);
      }
      // the whole conversation, and no way to add to it
      for (const text of [
        exchange.cue,
        ...sent.flatMap((item) => [item.text, String(item.call?.answer)]),
      ]) {
        await expect(main(app).getByText(text, { exact: true })).toBeVisible();
      }
      await expect(
        main(app).getByPlaceholder('Type something here…'),
      ).toBeHidden();
    });

    await test.step('the list of Exchanges', async () => {
      await goTo(app, '/exchanges');
      const cells = (name: string): Promise<string[]> =>
        listRow(app, name).locator('td').allInnerTexts();
      await expect(listRow(app, 'The way')).toBeVisible();
      const [, ...texts] = await cells('The way');
      expect(texts.slice(0, 5)).toEqual([
        'The way',
        'About the way.',
        '3',
        exchanges[0].exchange.interviewer.name,
        robin.name,
      ]);
      await listRow(app, 'The weather')
        .getByRole('link', { name: 'View' })
        .click();
      await expect(shown(app, 'Name')).toHaveText('The weather');
      await expect(shown(app, 'Hard Limit')).toHaveText('—');
      await expect(shown(app, 'Type')).toHaveText('Scale');
    });
  },
);

test(
  'an Interaction or Exchange that does not exist',
  {
    annotation: covers(
      'screens/interactions-page/not-found',
      'screens/exchanges-page/not-found',
      'screens/interactions-edit/not-found',
    ),
  },
  async ({ app }) => {
    await signIn(app);
    await goTo(app, `/interactions/${NOTHING}`);
    await expect(main(app)).toHaveText('Interaction Not Found');
    await goTo(app, `/exchanges/${NOTHING}`);
    await expect(main(app)).toHaveText('Exchange Not Found');
    await goTo(app, `/interactions/${NOTHING}/edit`);
    await expect(main(app)).toHaveText('Interaction Not Found');
    expect(await app.takeErrors()).toEqual([]);
  },
);

test(
  'change and delete an Interaction',
  {
    annotation: covers(
      'screens/interactions-edit/normal',
      'screens/interactions-edit/no-name',
      'screens/interactions/delete',
      'screens/exchanges/delete',
    ),
  },
  async ({ app }) => {
    const plan = {
      interactions: [
        { name: 'Goes', exchanges: [{ name: 'Goes too' }] },
        {
          name: 'Stays',
          exchanges: [{ name: 'Goes alone' }, { name: 'Rest' }],
        },
      ],
    };
    await prepare(app, plan);
    const interactions = (): Promise<Row[]> =>
      app.database.all('SELECT * FROM interaction ORDER BY "order"');
    const [goes, stays] = await interactions();
    await goTo(app, '/interactions');
    await fromRowMenu(app, 'Goes', 'Edit');
    await expect(field(app, 'ID')).toHaveValue(String(goes.id));
    await expect(field(app, 'Name')).toHaveValue('Goes');
    await field(app, 'Name').fill(' ');
    await save(app);
    await expect(main(app).getByRole('alert')).toHaveText(
      'A name is required.',
    );
    expect(await interactions()).toEqual([goes, stays]);
    const changes = { name: 'Went', description: 'Under another name.' };
    await field(app, 'Name').fill(changes.name);
    await field(app, 'Description').fill(changes.description);
    await save(app);
    expect(await idFromAddress(app, '/interactions')).toBe(goes.id);
    await expect(shown(app, 'Name')).toHaveText(changes.name);
    expect(await interactions()).toEqual([
      { ...goes, ...changes, updatedAt: expect.any(String) },
      stays,
    ]);

    const rows = async (): Promise<unknown> =>
      app.database.all(
        `SELECT interaction.name AS interaction, exchange.name AS exchange,
                count(message.id) AS messages
           FROM exchange
           JOIN interaction ON interaction.id = exchange.interactionId
           JOIN message ON message.exchangeId = exchange.id
          GROUP BY exchange.id ORDER BY exchange.name`,
      );
    await goTo(app, '/interactions');
    await fromRowMenu(app, 'Went', 'Delete');
    await expect(listRow(app, 'Went')).toBeHidden();
    await expect(listRow(app, 'Stays')).toBeVisible();
    expect(await rows()).toEqual([
      { interaction: 'Stays', exchange: 'Goes alone', messages: 1 },
      { interaction: 'Stays', exchange: 'Rest', messages: 1 },
    ]);
    await goTo(app, '/exchanges');
    await expect(listRow(app, 'Goes too')).toBeHidden();
    await fromRowMenu(app, 'Goes alone', 'Delete');
    await expect(listRow(app, 'Goes alone')).toBeHidden();
    expect(await rows()).toEqual([
      { interaction: 'Stays', exchange: 'Rest', messages: 1 },
    ]);
    // the interview begins with the Exchange that is left
    const [rest] = await app.database.all('SELECT id FROM exchange');
    expect(await interactions()).toMatchObject([{ currentExchange: rest.id }]);
  },
);

test(
  'a new Interaction does not take Exchanges away from an interview',
  {
    annotation: covers(
      'screens/interactions-new/normal',
      'screens/interactions-new/taken',
    ),
  },
  async ({ app }) => {
    const { protocol, participants } = await prepare(app, WALK);
    const [interaction] = protocol.interactions;
    const held = [
      await holdInteraction(app, persona, participants[0], interaction),
    ];
    await goTo(app, '/exchanges');
    await expect(listRow(app, 'The way')).toBeVisible();
    await goTo(app, '/interactions');
    await main(app).getByRole('link', { name: 'New Interaction' }).click();
    await field(app, 'Name').fill('Made by hand');
    await field(app, 'Description').fill('With an Exchange of an interview.');
    await field(app, 'Instructions').fill('Be brief.');
    await choose(app, 'Exchanges', 'The way');
    await save(app);
    const id = await idFromAddress(app, '/interactions');
    const [row] = await app.database.all(
      'SELECT * FROM interaction WHERE id = ?',
      id,
    );
    expect(row).toMatchObject({
      name: 'Made by hand',
      description: 'With an Exchange of an interview.',
    });
    await knownBug('new-interaction', () =>
      expect(row.modelInstructions).toBe('Be brief.'),
    );
    const sessions = await sessionsInDatabase(app.database);
    await knownBug('new-interaction', () =>
      expectSession(protocol, participants[0], held, sessions[0]),
    );
  },
);

test(
  'the page of a Simulation',
  {
    annotation: covers(
      'screens/simulations-page/participants',
      'screens/simulations-new/choices',
    ),
  },
  async ({ app }) => {
    const assistant = await make.assistant(app, 'Interviewer');
    const exchangeTemplates = [
      await make.exchangeTemplate(app, 'First', {
        assistant,
        timeLimit: 60,
        inputType: 'scale',
      }),
      await make.exchangeTemplate(app, 'Second', { assistant }),
    ];
    const interactionTemplate = await make.interactionTemplate(app, 'Talk', {
      exchangeTemplates,
    });
    const simulated = await make.artificialParticipant(app, 'Simulated');
    const id = await make.simulation(app, 'Simulation', {
      interactionTemplates: [interactionTemplate],
      participants: [simulated],
    });
    await signIn(app);
    await goTo(app, `/simulations/${id}`);
    await expect(shown(app, 'Name')).toHaveText('Simulation');
    const row = main(app).locator('tbody > tr').first();
    await expect(row).toContainText(/Simulated\s*First\s*Second\s*Start/);

    const copies = await app.database.all(
      `SELECT name, inputType, timeLimit, softLimit FROM exchange
        ORDER BY "order"`,
    );
    const templates = await app.database.all(
      `SELECT name, inputType, timeLimit, softLimit FROM exchange_template
        ORDER BY name`,
    );
    await knownBug('simulation-copies-less', () =>
      expect(copies).toEqual(templates),
    );

    // Simulations cannot run yet, and the page does not pretend otherwise
    await expect(row.getByRole('link', { name: 'Start' })).toHaveCSS(
      'pointer-events',
      'none',
    );
    await row.getByRole('link', { name: 'View' }).click();
    await idFromAddress(app, '/interactions');
    await expect(shown(app, 'Name')).toHaveText('Talk');
  },
);
