// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import {
  doneButton,
  enter,
  messageBox,
  rate,
  storedInteractions,
} from '../app/chat';
import { make } from '../app/make';
import { ask, prepare } from '../app/prepare';
import { RESEARCHER } from '../app/screens';
import { expect, test } from '../app/test';
import { record, send } from '../app/voice';
import { ENTITIES, everyEntity, rowsOf } from '../checks/entities';
import type { ExperimentPlan } from '../experiments/plan';
import { covers, knownBug } from '../matrix/matrix';

/**
 * Columns that stay empty, and why. One table holds all agents, so it has
 * columns that some of them do not need.
 */
const HAS_NO_MODEL = ['provider', 'model', 'parameters', 'baseUrl'];
const UNUSED: Record<string, string[]> = {
  // only participants have a prompt of their own next to the description
  'artificial-assistant': ['modelInstructions'],
  'artificial-evaluator': ['modelInstructions'],
  // Simulations cannot run yet
  'artificial-participant': HAS_NO_MODEL,
  'human-assistant': [...HAS_NO_MODEL, 'modelInstructions'],
  'human-participant': HAS_NO_MODEL,
  // no part of the app has ever set it
  'interaction-template': ['participantId'],
};

test.use({ appOptions: { voice: { programs: true, model: true } } });

test(
  'the database uses all its columns, and everything in it can be deleted',
  { annotation: covers(...everyEntity('stored'), ...everyEntity('deleted')) },
  async ({ app }) => {
    test.setTimeout(2 * 60_000);
    const model = {
      provider: 'openai-compatible',
      baseUrl: app.model.compatibleBaseUrl,
      model: 'simulated-large',
      parameters: { temperature: 0.4 },
    };
    const plan: ExperimentPlan = {
      name: 'Every column',
      description: 'Uses everything.',
      prompt: 'They have walked around a lake.',
      interviewer: { model },
      interactions: [
        {
          description: 'The long one.',
          prompt: 'Keep to the walk.',
          exchanges: [
            {
              description: 'Typed.',
              replies: 1,
              seconds: 600,
              criteria: [{ criterion: 'They say "enough".', model }],
              replyLimit: 1,
              messageOnReplyLimit: 'That was enough.',
            },
            { inputType: 'voice', replies: 1 },
            { inputType: 'scale', cue: 'I liked it.' },
          ],
        },
        { exchanges: [{ replies: 1 }] },
      ],
    };
    const prepared = await prepare(app, plan, [
      { name: 'Robin Example', prompt: 'They walk here every day.' },
    ]);
    await enter(app, prepared);
    await messageBox(app).pressSequentially('Rain.');
    await app.page.keyboard.press('Enter');
    await doneButton(app).click();
    await record(app);
    await send(app, ' A bell.\n');
    await doneButton(app).click();
    await rate(app, 5);
    await doneButton(app).click();
    await expect
      .poll(async () => (await storedInteractions(app))[0].completed)
      .toBe(true);

    // what the interview does not need
    const templates = await app.database.all<{ id: string }>(
      'SELECT id FROM interaction_template ORDER BY name',
    );
    const simulated = await make.artificialParticipant(app, 'Simulated', {
      modelInstructions: 'You have walked around a lake.',
    });
    await make.simulation(app, 'A trial run', {
      interactionTemplates: templates.map(({ id }) => id),
      participants: [simulated],
    });
    await make.humanAssistant(app, 'Alex Example');
    await make.participant(app, 'Sam Example');
    await make.trigger(app, 'described');
    await ask(app, 'setting:patch:one', {
      email: RESEARCHER,
      defaultModel: model,
      language: 'fr',
    });

    const full = await app.database.everything();
    for (const [id, { table }] of Object.entries(ENTITIES)) {
      const rows = rowsOf(full, id);
      expect(rows, id).not.toEqual([]);
      const columns = await app.database.all<{
        name: string;
        dflt_value: string | null;
      }>(`PRAGMA table_info("${table}")`);
      const unused = columns.filter(({ name, dflt_value: byDefault }) =>
        rows.every(
          ({ [name]: value }) =>
            value === null || `'${value}'` === byDefault || value === '',
        ),
      );
      const names = unused.map(({ name }) => name).sort();
      const allUsed = (): void =>
        expect(names, id).toEqual([...(UNUSED[id] ?? [])].sort());
      if (id === 'audio')
        await knownBug('recordings-lose-their-reply', allUsed);
      else allUsed();
    }

    // Everything can be deleted, once nothing uses it any more. Only what
    // belongs to it goes with it: the rest is there as before.
    const INTERVIEWS = ['exchange', 'exchange_triggers_trigger', 'interaction'];
    for (const [channel, entity, goes] of [
      [
        'experiment',
        'experiment',
        [
          'experiment',
          'experiment_interaction_template',
          'experiment_participants_agent',
          ...INTERVIEWS,
          'message',
          'event',
          'audio',
        ],
      ],
      [
        'simulation',
        'simulation',
        [
          'simulation',
          'simulation_interaction_template',
          'simulation_participants_agent',
          ...INTERVIEWS,
          'message',
        ],
      ],
      [
        'interaction:template',
        'interaction-template',
        ['interaction_template', 'interaction_template_exchange_template'],
      ],
      ['exchange:template', 'exchange-template', ['exchange_template']],
      ['trigger', 'trigger', ['trigger']],
      ['agent:artificial:assistant', 'artificial-assistant', ['agent']],
      ['agent:artificial:evaluator', 'artificial-evaluator', ['agent']],
      ['agent:artificial:participant', 'artificial-participant', ['agent']],
      ['agent', 'human-assistant', ['agent']],
      ['agent', 'human-participant', ['agent']],
    ] as const) {
      for (const { id } of rowsOf(full, entity)) {
        const before = await app.database.everything();
        const criteria = before.exchange_template_triggers_trigger.some(
          ({ exchangeTemplateId }) => exchangeTemplateId === id,
        );
        await ask(
          app,
          channel === 'agent' ? 'agent:delete' : `${channel}:delete:one`,
          { id },
        );
        const after = await app.database.everything();
        const changed = Object.keys(before).filter(
          (table) => before[table].length !== after[table].length,
        );
        expect(changed.sort(), `${channel} ${id}`).toEqual(
          [
            ...goes,
            ...(criteria ? ['exchange_template_triggers_trigger'] : []),
          ].sort(),
        );
        for (const [table, rows] of Object.entries(after)) {
          for (const row of rows) expect(before[table]).toContainEqual(row);
        }
      }
    }
    // the settings stay
    expect(await app.database.everything()).toEqual({
      ...Object.fromEntries(Object.keys(full).map((table) => [table, []])),
      setting: full.setting,
    });
  },
);
