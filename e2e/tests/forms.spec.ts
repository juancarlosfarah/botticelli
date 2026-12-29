// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { App } from '../app/app';
import {
  PROVIDERS,
  buildInForms,
  chooseNeeded,
  fillModel,
  makeInForm,
  makeNeeded,
} from '../app/build';
import {
  type HeldInteraction,
  type Participant,
  holdInteraction,
} from '../app/interview';
import { make } from '../app/make';
import {
  KINDS,
  type Kind,
  choose,
  field,
  fromRowMenu,
  idFromAddress,
  listRow,
  main,
  openNewForm,
  save,
  shown,
} from '../app/pages';
import { FULL, onFullDisk, saveKeys } from '../app/prepare';
import { API_KEY, RESEARCHER, goTo, signIn } from '../app/screens';
import { expect, test } from '../app/test';
import { expectPrompts, expectSession } from '../checks/interview';
import { sessionsInDatabase } from '../checks/sessions';
import { NOT_MET } from '../checks/triggers';
import {
  type ExperimentPlan,
  type ModelPlan,
  oneInteraction,
  writeExperiment,
} from '../experiments/plan';
import { covers } from '../matrix/matrix';
import { fixedQuestion } from '../model/simulatedModel';
import { STUDY_PERSONAS } from '../personas/personas';

/** An Experiment with a choice in every list that a form offers. */
const BY_HAND: ExperimentPlan = {
  name: 'A walk by hand',
  description: 'Every setting comes from a form.',
  prompt: 'People have just walked around a lake.',
  interviewer: {
    name: 'Lake guide',
    prompt: 'You ask people about their walks, one question at a time.',
    model: {
      provider: 'anthropic',
      model: 'simulated-small-2026-01-01',
      parameters: { temperature: 0.3, topP: 0.9, maxTokens: 120 },
    },
  },
  interactions: [
    {
      name: 'After the walk',
      description: 'The first interview.',
      prompt: 'Stay with what they noticed.',
      participantInstructions: 'We will talk about **your** walk.',
      participantInstructionsOnComplete: 'That was all. Thank you.',
      exchanges: [
        {
          name: 'The shore',
          cue: 'What did you see on the shore?',
          prompt: 'Ask about the shore.',
          replies: 3,
          criteria: [
            {
              criterion: 'Answer Yes if the participant has named a bird.',
              prompt: 'You judge conversations. Answer Yes or No.',
              model: {
                provider: 'google',
                model: 'simulated-judge',
                parameters: { temperature: 0 },
              },
            },
            {
              criterion: 'Answer Yes if the participant wants to stop.',
              prompt: 'You notice when people are tired.',
            },
          ],
          replyLimit: 5,
          messageOnComplete: 'That was the shore.',
        },
        {
          name: 'How it was',
          cue: 'I liked my walk.',
          prompt: 'This prompt is never sent.',
          inputType: 'scale',
          messageOnComplete: 'Thank you for the rating.',
        },
        {
          // the first in the alphabet, the last of the interview
          name: 'A last word',
          cue: 'Is there anything else?',
          prompt: 'Let them finish.',
          replies: 1,
          messageOnComplete: 'That was the last topic.',
        },
      ],
    },
  ],
};

test(
  'an Experiment made in the forms runs with exactly what was filled in',
  {
    annotation: covers(
      'screens/experiments-new/choices',
      'screens/interaction-templates-new/choices',
      'screens/exchange-templates-new/choices',
      'screens/triggers-new/choices',
      'screens/artificial-assistants-new/choices',
      'screens/artificial-evaluators-new/choices',
      'prompts/parameters/normal',
    ),
  },
  async ({ app }) => {
    test.setTimeout(3 * 60_000);
    const [persona] = STUDY_PERSONAS;
    const participant: Participant = {
      name: persona.name,
      prompt: 'They walk here every day.',
    };
    await saveKeys(app);
    await signIn(app);
    // the first criterion is met by the second reply, before the third
    const verdicts = [NOT_MET, NOT_MET, NOT_MET, NOT_MET, 'Yes'];
    app.model.answer = ({ model }, n): string =>
      model === 'simulated-judge'
        ? verdicts.shift() ?? NOT_MET
        : fixedQuestion(n);

    const { protocol } = await buildInForms(app, BY_HAND, [participant]);
    const held: HeldInteraction[] = [];
    for (const interaction of protocol.interactions) {
      held.push(await holdInteraction(app, persona, participant, interaction));
    }
    expect(verdicts).toEqual([]);
    expectPrompts(protocol, participant, held);
    const [stored, ...others] = await sessionsInDatabase(app.database);
    expect(others).toEqual([]);
    expectSession(protocol, participant, held, stored);
    expect(await app.takeErrors()).toEqual([]);
  },
);

test(
  'right after a start, the forms offer everything there is',
  {
    annotation: covers(
      'screens/experiments-new/choices',
      'screens/simulations-new/choices',
      'screens/interaction-templates-new/choices',
      'screens/exchange-templates-new/choices',
      'screens/triggers-new/choices',
    ),
  },
  async ({ app }) => {
    await make.assistant(app, 'Interviewer');
    await make.evaluator(app, 'Judge');
    await make.trigger(app, 'Criterion');
    await make.exchangeTemplate(app, 'Topic');
    await make.interactionTemplate(app, 'Interview');
    await make.participant(app, 'Robin');
    await make.artificialParticipant(app, 'Sam');
    await signIn(app);
    for (const [route, lists] of Object.entries({
      '/experiments/new': { Interactions: 'Interview', Participants: 'Robin' },
      '/simulations/new': { Interactions: 'Interview', Participants: 'Sam' },
      '/interactions/templates/new': { 'Exchange Templates': 'Topic' },
      '/exchanges/templates/new': {
        Interviewer: 'Interviewer',
        'When a language model judges these criteria met': 'Criterion',
      },
      '/triggers/new': { Evaluator: 'Judge' },
    })) {
      // the interface forgets what it knew, as when the app is started
      await app.reload();
      await signIn(app);
      await goTo(app, route);
      for (const [label, option] of Object.entries(lists)) {
        await choose(app, label, option);
      }
    }
    expect(await app.takeErrors()).toEqual([]);
  },
);

/** The settings of a language model, as the database holds them. */
const storedModel = async (
  app: App,
  id: string,
): Promise<Record<string, unknown>> => {
  const [{ provider, model, baseUrl, parameters }] = await app.database.all(
    'SELECT * FROM agent WHERE id = ?',
    id,
  );
  return {
    provider,
    model,
    baseUrl,
    parameters: parameters ? JSON.parse(String(parameters)) : null,
  };
};

const MODELS: Record<string, ModelPlan> = {
  openai: {
    provider: 'openai',
    model: 'simulated-large',
    parameters: { temperature: 2, topP: 1, maxTokens: 1 },
  },
  anthropic: {
    provider: 'anthropic',
    model: 'simulated-2026-05-13',
    parameters: { temperature: 0 },
  },
  google: {
    provider: 'google',
    model: 'models/simulated-with-a/slash',
    parameters: { topP: 0 },
  },
  'openai-compatible': {
    provider: 'openai-compatible',
    model: 'llama3.1:8b',
    baseUrl: 'http://127.0.0.1:9/v1',
    parameters: { maxTokens: 100_000 },
  },
};

for (const kindId of ['artificial-assistants', 'artificial-evaluators']) {
  const kind = KINDS.find(({ id }) => id === kindId) as Kind;
  test(
    `${kind.link}: any provider, model and parameters`,
    {
      annotation: covers(
        `screens/${kindId}-new/choices`,
        `screens/${kindId}-page/choices`,
        `screens/${kindId}-edit/choices`,
      ),
    },
    async ({ app }) => {
      await signIn(app);
      const expectStored = async (
        id: string,
        { baseUrl, ...model }: ModelPlan,
      ): Promise<void> => {
        expect(await storedModel(app, id)).toEqual({
          parameters: {},
          ...model,
          baseUrl: baseUrl ?? null,
        });
        const at = baseUrl ? ` (${baseUrl})` : '';
        await expect(shown(app, 'Language model')).toHaveText(
          `${PROVIDERS[model.provider]}${at} · ${model.model}`,
        );
      };
      for (const [provider, plan] of Object.entries(MODELS)) {
        const id = await makeInForm(app, kindId, { Name: provider }, () =>
          fillModel(app, plan),
        );
        await expectStored(id, plan);

        // from this provider to the next one, without its parameters
        await goTo(app, `${kind.path}/${id}/edit`);
        await expect(field(app, 'Model')).toHaveValue(plan.model);
        await expect(field(app, 'Temperature')).toHaveValue(
          String(plan.parameters?.temperature ?? ''),
        );
        const names = Object.keys(MODELS);
        const next = MODELS[names[(names.indexOf(provider) + 1) % 4]];
        const bare: ModelPlan = { ...next, parameters: {} };
        await fillModel(app, bare);
        await save(app);
        expect(await idFromAddress(app, kind.path)).toBe(id);
        await expectStored(id, bare);
      }
    },
  );

  test(
    `${kind.link}: settings that cannot be used are refused`,
    {
      annotation: covers(
        `screens/${kindId}-new/refused`,
        `screens/${kindId}-new/out-of-range`,
        `screens/${kindId}-new/suggested-model`,
      ),
    },
    async ({ app }) => {
      await signIn(app);
      const stored = (): Promise<unknown[]> =>
        app.database.all('SELECT * FROM agent');
      const alert = main(app).getByRole('alert').last();

      await openNewForm(app, kind);
      await field(app, 'Name').fill('Nowhere');
      await fillModel(app, MODELS['openai-compatible']);
      for (const [address, message] of [
        ['nowhere', 'The base URL is not a valid URL.'],
        ['ftp://127.0.0.1/v1', 'The base URL must start with http:// or'],
        ['http://me:secret@127.0.0.1/v1', 'must not contain a user name or'],
      ]) {
        await field(app, 'Base URL').fill(address);
        await save(app);
        await expect(alert).toContainText(message);
        await expect(app.page).toHaveURL(new RegExp(`#${kind.path}/new$`));
        await expect(field(app, 'Base URL')).toHaveValue(address);
        expect(await stored()).toEqual([]);
      }

      for (const [label, value] of [
        ['Temperature', '2.1'],
        ['Temperature', '-0.1'],
        ['Top P', '1.01'],
        ['Top P', '-0.1'],
        ['Max tokens', '0'],
        ['Max tokens', '1.5'],
      ]) {
        const before = await stored();
        await openNewForm(app, kind);
        await field(app, 'Name').fill(`${label} of ${value}`);
        await field(app, label).fill(value);
        await save(app);
        await expect(alert).toContainText(label);
        await expect(field(app, label)).toHaveValue(value);
        expect(await stored()).toEqual(before);
      }

      // an empty model is the one that the empty field suggests
      const id = await makeInForm(app, kindId, { Name: 'Any' }, async () => {
        await field(app, 'Model').fill('');
      });
      const suggested = 'gpt-4o-2024-11-20';
      expect((await storedModel(app, id)).model).toBe(suggested);
      await goTo(app, `${kind.path}/${id}/edit`);
      await field(app, 'Model').fill('');
      await expect(field(app, 'Model')).toHaveAttribute(
        'placeholder',
        suggested,
      );
    },
  );
}

test(
  'Exchange templates: numbers are whole and not negative',
  { annotation: covers('screens/exchange-templates-new/numbers') },
  async ({ app }) => {
    await signIn(app);
    const columns: Record<string, string> = {
      'After this many participant replies': 'softLimit',
      'After this many seconds': 'timeLimit',
      'Reply limit': 'hardLimit',
    };
    const kind = KINDS.find(({ id }) => id === 'exchange-templates') as Kind;
    for (const [typed, stored] of [
      ['12', 12],
      ['-3', 0],
      ['2.7', 2],
      ['0', 0],
      ['', 0],
      ['999999', 999_999],
    ] as const) {
      await openNewForm(app, kind);
      await field(app, 'Name').fill(`Numbers like ${typed}`);
      for (const label of Object.keys(columns)) {
        await field(app, label).fill(typed);
        // what the form shows is what it saves
        await expect(field(app, label)).toHaveValue(String(stored));
      }
      await save(app);
      const id = await idFromAddress(app, kind.path);
      await app.takeErrors();
      const [row] = await app.database.all(
        'SELECT * FROM exchange_template WHERE id = ?',
        id,
      );
      for (const [label, column] of Object.entries(columns)) {
        expect(row[column] ?? 0, `${label}: ${typed}`).toBe(stored);
      }
    }
  },
);

test(
  'a criterion needs instructions, and somebody who judges it',
  {
    annotation: covers(
      'screens/triggers-new/without-instructions',
      'screens/triggers-new/without-an-evaluator',
    ),
  },
  async ({ app }) => {
    // the first agent that there is must not become the judge
    await make.participant(app, 'Robin');
    await signIn(app);
    const triggers = KINDS.find(({ id }) => id === 'triggers') as Kind;
    await openNewForm(app, triggers);
    await field(app, 'Name').fill('Goodbye');
    await field(app, 'Instructions').fill('  ');
    await save(app);
    await expect(main(app).getByRole('alert')).toHaveText(
      'Instructions are required.',
    );
    await field(app, 'Instructions').fill('The participant says goodbye.');
    await save(app);
    await expect(main(app).getByRole('alert')).toHaveText(
      'An evaluator is required.',
    );
    await expect(field(app, 'Name')).toHaveValue('Goodbye');
    expect(await app.database.all('SELECT * FROM trigger')).toEqual([]);
  },
);

for (const kind of KINDS) {
  test(
    `${kind.link}: says why it was not saved, and is saved once`,
    {
      annotation: covers(
        `screens/${kind.id}-new/no-name`,
        `screens/${kind.id}-new/not-saved`,
        `screens/${kind.id}-new/twice`,
        `screens/${kind.id}-edit/no-name`,
        `screens/${kind.id}-edit/not-saved`,
      ),
    },
    async ({ app }) => {
      await makeNeeded(app, kind);
      await signIn(app);
      const rows = (): Promise<{ id: string; name: string }[]> =>
        app.database.all(`SELECT * FROM ${kind.table}`);
      const expectRefused = async (reason: string): Promise<void> => {
        const before = await rows();
        await save(app);
        await expect(main(app).getByRole('alert').last()).toContainText(reason);
        expect(await rows()).toEqual(before);
      };

      await openNewForm(app, kind);
      await expectRefused('A name is required.');
      await field(app, 'Name').fill('It stays');
      await chooseNeeded(app, kind);
      await onFullDisk(app, kind.table, () => expectRefused(FULL));
      await expect(field(app, 'Name')).toHaveValue('It stays');
      await main(app)
        .getByRole('button', { name: 'Save', exact: true })
        .dblclick();
      const id = await idFromAddress(app, kind.path);
      await app.settle();
      expect(await rows()).toMatchObject([{ id, name: 'It stays' }]);

      await goTo(app, `${kind.path}/${id}/edit`);
      await expect(field(app, 'Name')).toHaveValue('It stays');
      await field(app, 'Name').fill('   ');
      await expectRefused('A name is required.');
      await field(app, 'Name').fill('It has changed');
      await onFullDisk(app, kind.table, () => expectRefused(FULL));
      await expect(field(app, 'Name')).toHaveValue('It has changed');
      await save(app);
      expect(await idFromAddress(app, kind.path)).toBe(id);
      expect(await rows()).toMatchObject([{ id, name: 'It has changed' }]);
      expect(await app.takeErrors()).toEqual([]);
    },
  );
}

test(
  'who opens another page while something is being saved stays there',
  {
    annotation: covers(
      'screens/leaving/new',
      'screens/leaving/edit',
      'screens/leaving/settings',
      'screens/leaving/language-model',
      'screens/leaving/import',
    ),
  },
  async ({ app }) => {
    const id = await make.participant(app, 'Robin');
    await signIn(app);
    const file = app.file('experiment.botticelli.json');
    writeExperiment(file, { ...oneInteraction({}), name: 'From a file' });

    /** Does something that is stored as `expected`, and leaves meanwhile. */
    const leave = async (
      act: () => Promise<void>,
      stored: string,
      expected: Record<string, unknown>,
    ): Promise<void> => {
      await app.slowDisk(400);
      await act();
      await goTo(app, '/support');
      await expect
        .poll(() => app.database.all(stored))
        .toEqual([expect.objectContaining(expected)]);
      await app.slowDisk(0);
      for (let i = 0; i < 5; i += 1) {
        await app.page.waitForTimeout(100);
        expect(new URL(app.page.url()).hash, stored).toBe('#/support');
      }
    };

    const [people] = KINDS.filter(({ id: of }) => of === 'human-participants');
    await openNewForm(app, people);
    await field(app, 'Name').fill('Kim');
    await leave(() => save(app), `SELECT * FROM agent WHERE name = 'Kim'`, {
      type: 'HumanParticipant',
    });
    await goTo(app, `${people.path}/${id}/edit`);
    await expect(field(app, 'Name')).toHaveValue('Robin');
    await field(app, 'Name').fill('Alex');
    await leave(() => save(app), `SELECT * FROM agent WHERE name = 'Alex'`, {
      id,
    });
    await goTo(app, '/settings/edit');
    await field(app, 'Model').fill('simulated-small');
    const setting = `SELECT * FROM setting WHERE email = '${RESEARCHER}'`;
    await leave(() => save(app), setting, {
      defaultModel: expect.stringContaining('simulated-small'),
    });
    await goTo(app, '/settings/language-models/setup?provider=anthropic');
    await field(app, 'Model').fill('simulated-large');
    await main(app).getByLabel('API key').fill(API_KEY);
    await leave(() => save(app), setting, {
      defaultModel: expect.stringContaining('anthropic'),
    });
    await goTo(app, '/experiments');
    await app.answerDialog(file);
    await leave(
      () => main(app).getByRole('button', { name: 'Import…' }).click(),
      'SELECT * FROM experiment',
      { name: 'From a file' },
    );
    // it is there when somebody comes back
    await goTo(app, '/experiments');
    await expect(listRow(app, 'From a file')).toBeVisible();
  },
);

test(
  'an Exchange can ask for another kind of answer later',
  { annotation: covers('screens/exchange-templates-edit/choices') },
  async ({ app }) => {
    const id = await make.exchangeTemplate(app, 'How it was');
    await signIn(app);
    const path = '/exchanges/templates';
    await goTo(app, `${path}/${id}/edit`);
    await expect(field(app, 'Name')).toHaveValue('How it was');
    await choose(app, 'Input Type', 'Scale');
    await save(app);
    await idFromAddress(app, path);
    await expect(shown(app, 'Input Type')).toHaveText('Scale');
    expect(
      await app.database.all('SELECT inputType FROM exchange_template'),
    ).toEqual([{ inputType: 'scale' }]);
  },
);

/** What still needs what, from the bottom of an Experiment to its top. */
test(
  'nothing that is still in use can be deleted',
  {
    annotation: covers(
      'screens/artificial-assistants/in-use',
      'screens/artificial-evaluators/in-use',
      'screens/triggers/in-use',
      'screens/exchange-templates/in-use',
      'screens/interaction-templates/in-use',
      'screens/human-participants/in-use',
      'screens/artificial-participants/in-use',
    ),
  },
  async ({ app }) => {
    const assistant = await make.assistant(app, 'Interviewer');
    const evaluator = await make.evaluator(app, 'Evaluator');
    const trigger = await make.trigger(app, 'Criterion', { evaluator });
    const exchangeTemplate = await make.exchangeTemplate(app, 'Topic', {
      assistant,
      triggers: [trigger],
    });
    const interactionTemplate = await make.interactionTemplate(
      app,
      'Interview',
      {
        exchangeTemplates: [exchangeTemplate],
      },
    );
    const participant = await make.participant(app, 'Robin');
    const simulated = await make.artificialParticipant(app, 'Simulated');
    await make.experiment(app, 'Experiment', {
      interactionTemplates: [interactionTemplate],
      participants: [participant],
    });
    await make.simulation(app, 'Simulation', {
      interactionTemplates: [interactionTemplate],
      participants: [simulated],
    });
    // these two have no Interactions, and still take part
    await make.experiment(app, 'Later', {
      participants: [await make.participant(app, 'Kim')],
    });
    await make.simulation(app, 'Later, too', {
      participants: [await make.artificialParticipant(app, 'Second')],
    });
    await signIn(app);

    for (const [kindId, name] of [
      ['artificial-assistants', 'Interviewer'],
      ['artificial-evaluators', 'Evaluator'],
      ['triggers', 'Criterion'],
      ['exchange-templates', 'Topic'],
      ['interaction-templates', 'Interview'],
      ['human-participants', 'Robin'],
      ['human-participants', 'Kim'],
      ['artificial-participants', 'Simulated'],
      ['artificial-participants', 'Second'],
    ]) {
      const kind = KINDS.find(({ id }) => id === kindId) as Kind;
      const before = await app.database.everything();
      await goTo(app, kind.path);
      await fromRowMenu(app, name, 'Delete');
      const message = app.page.getByRole('alertdialog');
      await expect(message).toContainText(
        'This cannot be deleted because it is still in use.',
      );
      await message.getByRole('button', { name: 'Close' }).click();
      await expect(message).toBeHidden();
      await expect(listRow(app, name)).toBeVisible();
      expect(await app.database.everything(), `after ${name}`).toEqual(before);
    }
    expect(await app.takeErrors()).toEqual([]);
  },
);
