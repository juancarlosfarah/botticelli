// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { enter, rate } from '../app/chat';
import type { Row } from '../app/database';
import { type HeldInteraction, holdInteraction } from '../app/interview';
import { make } from '../app/make';
import {
  KINDS,
  type Kind,
  choose,
  cut,
  field,
  fromRowMenu,
  idFromAddress,
  listRow,
  main,
  openNewForm,
  save,
  shown,
} from '../app/pages';
import { type Prepared, prepare } from '../app/prepare';
import { goTo, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { oneInteraction } from '../experiments/plan';
import { covers } from '../matrix/matrix';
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
          criteria: [
            { criterion: 'Answer Yes if they say where they were.' },
            { criterion: 'Answer Yes if they say when it was.' },
          ],
        },
        { name: 'The weather', inputType: 'scale' as const, seconds: 600 },
      ],
    },
  ],
};
// what completes an Exchange, as its page names it
const REPLIES = 'Trigger: after this many participant replies';
const SECONDS = 'Trigger: after this many seconds';
const CRITERIA = 'Trigger: criteria judged by a language model';
const NOTHING = '00000000-0000-4000-8000-000000000000';

test(
  'the pages of an interview that was held',
  {
    annotation: covers(
      'screens/interactions/normal',
      'screens/interactions-page/normal',
      'screens/exchanges/normal',
      'screens/exchanges/no-form',
      'screens/exchanges-page/normal',
      'screens/exchanges-page/rating',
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
        [REPLIES]: '1',
        [SECONDS]: '—',
        'Reply limit': '2',
      })) {
        await expect(shown(app, label), label).toHaveText(text);
      }
      const criteria = shown(app, CRITERIA).getByRole('listitem');
      await expect(criteria).toHaveCount(2);
      expect((await criteria.allInnerTexts()).sort()).toEqual([
        'Criterion 1.1.1',
        'Criterion 1.1.2',
      ]);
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
      // there is no form for an Exchange that has begun or may begin any time
      await listRow(app, 'The way').getByRole('button').last().click();
      const items = app.page.getByRole('menu').getByRole('menuitem');
      await expect(items).toHaveText(['Delete']);
      // the key goes to what has the focus, which moves into the menu
      await expect(items).toBeFocused();
      await app.page.keyboard.press('Escape');
      await expect(items).toBeHidden();
      await listRow(app, 'The weather')
        .getByRole('link', { name: 'View' })
        .click();
      await expect(shown(app, 'Name')).toHaveText('The weather');
      await expect(shown(app, 'Type')).toHaveText('Scale');
      await expect(shown(app, REPLIES)).toHaveText('1');
      await expect(shown(app, SECONDS)).toHaveText('600');
      await expect(shown(app, CRITERIA)).toHaveText('—');
      await expect(shown(app, 'Reply limit')).toHaveText('—');
    });
  },
);

test(
  'the list of Exchanges keeps its numbers while one is being completed',
  { annotation: covers('screens/exchanges/checked') },
  async ({ app }) => {
    const rating = { name: 'Rating', inputType: 'scale' as const };
    const prepared = await prepare(app, oneInteraction(rating));
    const stored = (sql: string): Promise<number> =>
      app.database.all(sql).then(({ length }) => length);
    await enter(app, prepared);

    // the list is there before the Exchange has been stored as completed
    await app.slowDisk(2_000);
    await rate(app, 4);
    await expect.poll(() => stored('SELECT id FROM message')).toBe(2);
    await goTo(app, '/exchanges');
    const messages = listRow(app, 'Rating').locator('td').nth(3);
    await expect(messages).toHaveText('2');
    await expect
      .poll(() => stored('SELECT id FROM exchange WHERE completed'))
      .toBe(1);
    await app.settle();
    await expect(messages).toHaveText('2');
  },
);

test(
  'pages and lists show a dash where something is missing',
  {
    annotation: covers(
      'screens/interactions/missing',
      'screens/interactions-page/missing',
      'screens/interaction-templates-page/missing',
      'screens/exchanges/missing',
      'screens/exchanges-page/missing',
      'screens/exchange-templates-page/missing',
      'screens/triggers-page/missing',
    ),
  },
  async ({ app }) => {
    const nobody = { interviewer: null, criteria: [{ criterion: 'Said.' }] };
    await prepare(app, {
      interactions: [
        { name: 'Empty', exchanges: [] },
        { name: 'Bare', exchanges: [{ name: 'Alone', ...nobody }] },
      ],
    });
    const idIn = async (table: string, name = 'Empty'): Promise<string> => {
      const [{ id }] = await app.database.all<{ id: string }>(
        `SELECT id FROM "${table}" WHERE name = ?`,
        name,
      );
      return id;
    };
    /** Opens a page and compares what is below these labels. */
    const expectDash = async (
      path: string,
      ...labels: string[]
    ): Promise<void> => {
      await goTo(app, path);
      for (const label of labels) {
        await expect(shown(app, label), `${path}: ${label}`).toHaveText('—');
      }
    };
    const columns = (name: string): Promise<string[]> =>
      listRow(app, name).locator('td').allInnerTexts();

    // what a researcher may leave out
    await expectDash(`/interactions/${await idIn('interaction')}`, 'Exchanges');
    await expectDash(
      `/interactions/templates/${await idIn('interaction_template')}`,
      'Exchange Templates',
    );
    const template = await idIn('exchange_template', 'Alone');
    await expectDash(
      `/exchanges/templates/${template}`,
      'Interviewer',
      REPLIES,
      SECONDS,
      'Reply limit',
    );
    const exchange = await idIn('exchange', 'Alone');
    await expectDash(`/exchanges/${exchange}`, 'Assistant', REPLIES, SECONDS);

    // what the app would not let anybody take away
    const trigger = await idIn('trigger', 'Criterion 2.1.1');
    for (const change of [
      `UPDATE trigger SET name = '', evaluatorId = NULL`,
      'UPDATE interaction SET participantId = NULL, experimentId = NULL',
    ]) {
      await app.database.change(change);
    }
    await expectDash(`/triggers/${trigger}`, 'Evaluator');
    await expectDash(
      `/interactions/${await idIn('interaction')}`,
      'Experiment',
    );
    await expectDash(`/exchanges/${exchange}`, 'Participant', CRITERIA);
    await goTo(app, '/interactions');
    await expect(listRow(app, 'Bare')).toContainText('—');
    await app.database.change(
      'UPDATE exchange SET interactionId = NULL, "order" = NULL',
    );
    await goTo(app, '/exchanges');
    await expect(listRow(app, 'Alone')).toBeVisible();
    expect((await columns('Alone')).slice(3, 6)).toEqual(['1', '—', '—']);
    await expectDash(`/exchanges/${exchange}`, 'Interaction', 'Order');
    expect(await app.takeErrors()).toEqual([]);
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
  'the page of a Simulation',
  {
    annotation: covers(
      'screens/simulations-page/participants',
      'screens/simulations-page/progress',
      'screens/simulations-page/deleted-interaction',
      'screens/simulations-page/nameless',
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
    await make.interactionTemplate(app, 'Greeting', {
      exchangeTemplates: [
        await make.exchangeTemplate(app, 'Hello', { assistant }),
      ],
    });
    await make.interactionTemplate(app, 'Talk', { exchangeTemplates });
    await make.artificialParticipant(app, 'Simulated');
    await signIn(app);
    const simulations = KINDS.find(({ id }) => id === 'simulations') as Kind;
    await openNewForm(app, simulations);
    await field(app, 'Name').fill('Simulation');
    await choose(app, 'Interactions', 'Greeting', 'Talk');
    await choose(app, 'Participants', 'Simulated');
    await save(app);
    const id = await idFromAddress(app, simulations.path);
    await expect(shown(app, 'Name')).toHaveText('Simulation');
    const row = main(app).locator('tbody > tr').first();
    const columns = row.locator(':scope > td');
    await expect(main(app).locator('thead th')).toHaveText([
      'Name',
      'Greeting',
      'Talk',
    ]);
    await expect(columns).toHaveText([
      'Simulated',
      /^Hello\s*StartView$/,
      /^First\s*Second\s*StartView$/,
    ]);

    const copies = await app.database.all(
      `SELECT name, inputType, timeLimit, softLimit FROM exchange
        ORDER BY name`,
    );
    const templates = await app.database.all(
      `SELECT name, inputType, timeLimit, softLimit FROM exchange_template
        ORDER BY name`,
    );
    expect(copies).toEqual(templates);

    // what is left stays under its own heading
    await goTo(app, '/interactions');
    await fromRowMenu(app, 'Greeting', 'Delete');
    await expect(listRow(app, 'Greeting')).toBeHidden();
    await goTo(app, `/simulations/${id}`);
    await expect(columns).toHaveText([
      'Simulated',
      '',
      /^First\s*Second\s*StartView$/,
    ]);

    // Simulations cannot run yet, and the page does not pretend otherwise
    await expect(row.getByRole('link', { name: 'Start' })).toHaveCSS(
      'pointer-events',
      'none',
    );
    // once they can, it will show how far each participant is
    const chips = row.locator('.MuiChip-root');
    const expectProgress = async (...classes: RegExp[]): Promise<void> => {
      await goTo(app, '/support');
      await goTo(app, `/simulations/${id}`);
      await expect(chips).toHaveClass(classes);
    };
    await expectProgress(/colorPrimary/, /colorPrimary/);
    await app.database.change('UPDATE interaction SET started = 1');
    await app.database.change(
      `UPDATE exchange SET started = 1, completed = name = 'First',
              dismissed = name = 'First'`,
    );
    await expectProgress(/colorSuccess/, /colorWarning/);
    await expect(chips).toHaveText(['First ✓', 'Second']);
    await expect(row.getByRole('link')).toHaveText(['Resume', 'View']);
    await app.database.change('UPDATE interaction SET completed = 1');
    await app.database.change('UPDATE exchange SET completed = 1');
    await expectProgress(/colorSuccess/, /colorSuccess/);
    await expect(row.getByRole('link')).toHaveText(['View']);

    // an Interaction template needs no name
    await app.database.change("UPDATE interaction_template SET name = ''");
    await goTo(app, '/support');
    await goTo(app, `/simulations/${id}`);
    await expect(main(app).locator('thead th')).toHaveText(['Name', '—', '—']);

    await row.getByRole('link', { name: 'View' }).click();
    await idFromAddress(app, '/interactions');
    await expect(shown(app, 'Name')).toHaveText('Talk');
  },
);
