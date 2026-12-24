// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

import { make } from '../app/make';
import { field, idFromAddress, main, save } from '../app/pages';
import { ask } from '../app/prepare';
import { RESEARCHER, goTo, signIn } from '../app/screens';
import { Talk } from '../app/talk';
import { expect, test } from '../app/test';
import { CASE_STUDY } from '../checks/protocol';
import { SIMULATED } from '../experiments/plan';
import { covers } from '../matrix/matrix';

/**
 * What the paper says about the app and its case study, as
 * `docs/paper-parity.md` lists it. Most of it is checked where the app is
 * tested: this file has what no other test needs.
 */
const REPOSITORY = path.resolve(__dirname, '../..');

type Example = {
  experiment: { name: string; prompt: string; interactions: string[] };
  interviewers: { prompt: string; model: Record<string, unknown> }[];
  evaluators: unknown[];
  criteria: unknown[];
  exchanges: {
    key: string;
    cue: string;
    prompt: string;
    inputType: string;
    triggers: Record<string, unknown>;
    replyLimit?: number;
  }[];
  interactions: { key: string; prompt: string; exchanges: string[] }[];
};
const readExample = (): Example =>
  JSON.parse(fs.readFileSync(CASE_STUDY, 'utf8'));

test(
  'the example is the protocol of the case study',
  {
    annotation: covers(
      ...['c1', 'c3', 'c4', 'c5', 'c7', 'c8', 'c9', 'c10', 'c12', 'c13'].map(
        (id) => `paper/${id}/normal`,
      ),
    ),
  },
  () => {
    const example = readExample();
    const { experiment, interviewers, interactions } = example;
    const exchangesOf = (index: number): Example['exchanges'] =>
      interactions[index].exchanges.map((key) => {
        const found = example.exchanges.find(
          (exchange) => exchange.key === key,
        );
        if (!found) throw new Error(key);
        return found;
      });
    const shape = (index: number): string[] =>
      exchangesOf(index).map(
        ({ inputType, triggers, replyLimit }) =>
          `${inputType} ${JSON.stringify(triggers)} ${replyLimit ?? '-'}`,
      );

    expect(experiment.interactions).toEqual(interactions.map(({ key }) => key));
    expect(interactions).toHaveLength(3);
    const [familiarization, first, second] = interactions;
    expect(shape(0)).toEqual([
      'text {"replies":3} -',
      'text {"replies":2} -',
      'scale {"replies":1} -',
    ]);
    expect(shape(1)).toEqual([
      'text {"replies":6} -',
      ...Array(4).fill('text {"replies":4} -'),
      ...Array(4).fill('scale {"replies":1} 1'),
    ]);
    expect(second.exchanges).toEqual(first.exchanges);
    expect(second.prompt).toBe(first.prompt);
    expect(familiarization.prompt).not.toBe(first.prompt);

    // four statements, each first to talk about and then to rate
    const statement = ({ cue }: { cue: string }): string =>
      (/\*\*(.+?)\W*\*\*/.exec(cue) ?? [])[1];
    const [, ...rest] = exchangesOf(1);
    const topics = rest.slice(0, 4).map(statement);
    expect(new Set(topics).size).toBe(4);
    expect(rest.slice(4).map(statement)).toEqual(topics);

    expect(interviewers).toHaveLength(1);
    expect(interviewers[0].model).toEqual({
      provider: 'openai',
      model: 'gpt-4o-2024-05-13',
    });
    expect(experiment.prompt).toBe('');
    const prompts = [interviewers, interactions, example.exchanges]
      .flat()
      .map(({ prompt }) => prompt);
    expect(prompts.filter((prompt) => !prompt.trim())).toEqual([]);
    expect([example.evaluators, example.criteria]).toEqual([[], []]);

    // These texts have been compared with the paper, see paper-parity.md. If
    // one has to change, compare them again before changing this.
    const texts = [...prompts, ...example.exchanges.map(({ cue }) => cue)];
    expect(texts).toHaveLength(1 + 3 + 12 + 12);
    expect(
      createHash('sha256').update(texts.join('\n\0\n')).digest('hex'),
    ).toBe('54c4ccd6cfa3d903a5835d0b1e76d3b3e15e448f2ac559a4b72f9e8e096be781');
  },
);

test(
  'the interviews of the case study can be held in either order',
  { annotation: covers('paper/c2/normal') },
  async ({ sharedApp: app }) => {
    const { experiment, ...parts } = readExample();
    const [familiarization, first, second] = experiment.interactions;
    const orders = [
      [familiarization, first, second],
      [familiarization, second, first],
    ];
    const names = parts.interactions.map(({ key }) => key);
    for (const [n, interactions] of orders.entries()) {
      const file = app.file(`order-${n}.botticelli.json`);
      fs.writeFileSync(
        file,
        JSON.stringify({
          experiment: { ...experiment, interactions },
          ...parts,
        }),
      );
      await app.answerDialog(file);
      const imported = await ask<{ experiment: { id: string } }>(
        app,
        'experiment:import',
        { email: RESEARCHER },
      );
      const experimentId = imported.experiment.id;
      await ask(app, 'experiment:participants:add', {
        experimentId,
        participants: [await make.participant(app, `Robin ${n}`)],
        email: RESEARCHER,
      });
      const rows = await app.database.all<{ modelInstructions: string }>(
        `SELECT * FROM interaction WHERE experimentId = ? ORDER BY "order"`,
        experimentId,
      );
      expect(rows).toMatchObject(
        interactions.map((key) => {
          const { prompt, ...rest } = parts.interactions[names.indexOf(key)];
          return {
            name: (rest as unknown as { name: string }).name,
            modelInstructions: prompt,
          };
        }),
      );
    }
  },
);

test(
  'one Interviewer asks the Questions of two Experiments',
  { annotation: covers('paper/m8/normal') },
  async ({ app }) => {
    await ask(app, 'llm:credential:save', {
      provider: SIMULATED.provider,
      apiKey: 'sk-simulated-0123456789abcdef',
    });
    const first = await Talk.start(app, SIMULATED);
    const second = await Talk.start(app, SIMULATED, first.interviewer);
    const [{ count }] = await app.database.all<{ count: number }>(
      'SELECT COUNT(*) AS count FROM experiment',
    );
    expect(count).toBe(2);
    const description = 'You ask people about birds.';
    await first.say('It was quiet.');
    await ask(app, 'agent:artificial:assistant:patch:one', {
      id: first.interviewer,
      description,
    });
    await first.say('It still is.');
    await second.say('It rained.');
    const toldFirst = app.model.chats.map(
      ({ body }) => (body as { messages: { content: string }[] }).messages[0],
    );
    expect(toldFirst.map(({ content }) => content)).toEqual([
      Talk.LAYERS[0],
      description,
      description,
    ]);
  },
);

test(
  'changes to the design count for participants who are added later',
  { annotation: covers('paper/i4/normal') },
  async ({ app }) => {
    const exchangeTemplate = await make.exchangeTemplate(app, 'Flowers');
    const interactionTemplate = await make.interactionTemplate(app, 'Visit', {
      exchangeTemplates: [exchangeTemplate],
    });
    const early = await make.participant(app, 'Early');
    const late = await make.participant(app, 'Late');
    const experimentId = await make.experiment(app, 'Garden', {
      interactionTemplates: [interactionTemplate],
      participants: [early],
    });
    const got = (participant: string): Promise<unknown[]> =>
      app.database.all(
        `SELECT interaction.description, exchange.cue
           FROM interaction JOIN exchange ON exchange.interactionId = interaction.id
          WHERE participantId = ?`,
        participant,
      );
    const before = [
      { description: 'The Interaction Visit.', cue: 'What about Flowers?' },
    ];
    expect(await got(early)).toEqual(before);
    await signIn(app);
    for (const [path, id, label, text] of [
      ['/exchanges/templates', exchangeTemplate, 'Cue', 'Which flowers?'],
      [
        '/interactions/templates',
        interactionTemplate,
        'Description',
        'A shorter visit.',
      ],
    ]) {
      await goTo(app, `${path}/${id}/edit`);
      await field(app, label).fill(text);
      await save(app);
      // once it is saved, the app shows its page
      expect(await idFromAddress(app, path)).toBe(id);
      await expect(main(app)).toContainText(text);
    }
    await ask(app, 'experiment:participants:add', {
      experimentId,
      participants: [late],
      email: RESEARCHER,
    });
    expect(await got(early)).toEqual(before);
    expect(await got(late)).toEqual([
      { description: 'A shorter visit.', cue: 'Which flowers?' },
    ]);
  },
);

test(
  'the app is open source, and has a window of its own',
  { annotation: covers('paper/i1/normal', 'paper/i2/normal') },
  async ({ sharedApp: app }) => {
    const license = fs.readFileSync(path.join(REPOSITORY, 'LICENSE'), 'utf8');
    expect(license).toMatch(
      /^\s*GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3,/,
    );
    const manifest = JSON.parse(
      fs.readFileSync(path.join(REPOSITORY, 'package.json'), 'utf8'),
    );
    expect(manifest.license).toBe('AGPL-3.0-only');
    const windows = await app.electron.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((window) => window.isVisible()),
    );
    expect(windows).toEqual([true]);
  },
);
