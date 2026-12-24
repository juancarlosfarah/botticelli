// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { EntityManager } from 'typeorm';
import { describe, expect, it } from 'vitest';

import { Agent } from '../entity/Agent';
import { Exchange } from '../entity/Exchange';
import { Experiment } from '../entity/Experiment';
import { Interaction } from '../entity/Interaction';
import { InteractionTemplate } from '../entity/InteractionTemplate';
import { Message } from '../entity/Message';
import { Simulation } from '../entity/Simulation';
import {
  addParticipantsToExperiment,
  instantiateInteraction,
} from './instantiate';

type Fake = EntityManager & {
  saved: object[];
  linked: { relation: string; of: unknown; add: unknown }[];
};

/** Saves in memory, giving each new entity an ID. */
function fakeManager(
  rows: {
    experiments?: Experiment[];
    templates?: InteractionTemplate[];
    agents?: Agent[];
  } = {},
): Fake {
  const saved: object[] = [];
  const linked: Fake['linked'] = [];
  let next = 0;
  const save = async <T extends { id?: string }>(
    entity: T | T[],
  ): Promise<T | T[]> => {
    for (const item of Array.isArray(entity) ? entity : [entity]) {
      if (!item.id) item.id = `id-${(next += 1)}`;
      saved.push(item);
    }
    return entity;
  };
  const byId = <T extends { id: string }>(
    list: T[] | undefined,
    id: unknown,
  ): T | null => list?.find((item) => item.id === id) ?? null;
  return {
    saved,
    linked,
    save,
    // only what adding participants uses: the join table of a relation
    createQueryBuilder: (): unknown => ({
      relation: (_target: unknown, relation: string) => ({
        of: (of: unknown) => ({
          add: async (add: unknown): Promise<void> => {
            linked.push({ relation, of, add });
          },
        }),
      }),
    }),
    findOne: async (target: unknown, options: { where: { id: string } }) =>
      target === Experiment
        ? byId(rows.experiments, options.where.id)
        : byId(rows.templates, options.where.id),
    findBy: async (_target: unknown, where: { id: string }[]) =>
      where.map(({ id }) => byId(rows.agents, id)).filter(Boolean),
  } as unknown as Fake;
}

const interviewer = Object.assign(new Agent(), {
  id: 'interviewer',
  name: 'Interviewer',
});

const template = (): InteractionTemplate =>
  Object.assign(new InteractionTemplate(), {
    id: 'template-1',
    name: 'Main',
    description: 'After the task.',
    modelInstructions: 'Interview the participant.',
    participantInstructions: 'Click Start.',
    participantInstructionsOnComplete: 'Thank you.',
    // stored in any order: the order column is what counts
    exchangeTemplates: [2, 0, 1].map((order) => ({
      order,
      exchangeTemplate: {
        id: `exchange-template-${order}`,
        name: `E${order + 1}`,
        description: '',
        instructions: `Prompt ${order + 1}`,
        cue: order === 2 ? '' : `Cue ${order + 1}`,
        inputType: order === 2 ? 'scale' : 'text',
        softLimit: order === 0 ? 6 : 1,
        hardLimit: order === 2 ? 1 : 0,
        timeLimit: order === 1 ? 90 : 0,
        participantInstructionsOnComplete: 'Done.',
        participantInstructionsOnHardComplete: '',
        assistant: interviewer,
        // a template without Triggers loaded
        triggers: order === 1 ? undefined : [],
      },
    })),
  });

describe('instantiateInteraction', () => {
  it('copies the template into a linked list of Exchanges that start with their cues', async () => {
    const manager = fakeManager();
    const participant = Object.assign(new Agent(), { id: 'participant' });
    const experiment = Object.assign(new Experiment(), { id: 'experiment' });

    const interaction = await instantiateInteraction(manager, {
      experiment,
      template: template(),
      order: 3,
      participant,
      email: 'researcher@example.org',
    });

    expect(interaction).toMatchObject({
      name: 'Main',
      modelInstructions: 'Interview the participant.',
      participantInstructions: 'Click Start.',
      participantInstructionsOnComplete: 'Thank you.',
      order: 3,
      email: 'researcher@example.org',
      participant,
      experiment,
    });

    const exchanges = manager.saved
      .filter((item): item is Exchange => item instanceof Exchange)
      .filter((item, index, list) => list.indexOf(item) === index)
      .sort((a, b) => a.order - b.order);
    expect(exchanges.map((item) => item.name)).toEqual(['E1', 'E2', 'E3']);
    expect(exchanges.map((item) => item.next)).toEqual([
      exchanges[1].id,
      exchanges[2].id,
      undefined,
    ]);
    expect(interaction.currentExchange).toBe(exchanges[0].id);
    expect(exchanges[0]).toMatchObject({
      instructions: 'Prompt 1',
      softLimit: 6,
      email: 'researcher@example.org',
      interaction,
      triggers: [],
    });
    expect(exchanges[1]).toMatchObject({ timeLimit: 90, triggers: [] });
    expect(exchanges[2]).toMatchObject({ inputType: 'scale', hardLimit: 1 });

    const cues = manager.saved.filter(
      (item): item is Message => item instanceof Message,
    );
    expect(cues.map((item) => [item.content, item.sender])).toEqual([
      ['Cue 2', interviewer],
      ['Cue 1', interviewer],
    ]);
  });

  it('makes one for a Simulation, too', async () => {
    const simulation = Object.assign(new Simulation(), { id: 'simulation' });
    const interaction = await instantiateInteraction(fakeManager(), {
      simulation,
      template: template(),
      order: 0,
      participant: Object.assign(new Agent(), { id: 'participant' }),
      email: 'researcher@example.org',
    });
    expect(interaction.simulation).toBe(simulation);
    expect(interaction.experiment).toBeUndefined();
  });

  it('makes an Interaction without Exchanges, too', async () => {
    const manager = fakeManager();
    const empty = Object.assign(template(), { exchangeTemplates: undefined });
    const interaction = await instantiateInteraction(manager, {
      template: empty,
      order: 0,
      participant: Object.assign(new Agent(), { id: 'participant' }),
      email: 'researcher@example.org',
    });
    expect(interaction.name).toBe('Main');
    expect(interaction.currentExchange).toBeUndefined();
    expect(interaction.experiment).toBeUndefined();
    expect(interaction.simulation).toBeUndefined();
    expect(new Set(manager.saved)).toEqual(new Set([interaction]));
  });
});

describe('addParticipantsToExperiment', () => {
  const setUp = (): { manager: Fake; experiment: Experiment } => {
    const existing = Object.assign(new Agent(), { id: 'existing' });
    const experiment = Object.assign(new Experiment(), {
      id: 'experiment',
      participants: [existing],
      interactionTemplates: [
        { order: 1, interactionTemplate: { id: 'template-2' } },
        { order: 0, interactionTemplate: { id: 'template-1' } },
      ],
    });
    const second = Object.assign(template(), {
      id: 'template-2',
      name: 'Second',
    });
    const manager = fakeManager({
      experiments: [experiment],
      templates: [template(), second],
      agents: [existing, Object.assign(new Agent(), { id: 'new' })],
    });
    return { manager, experiment };
  };

  it('gives each new participant the Experiment’s Interactions, in order', async () => {
    const { manager, experiment } = setUp();
    const added = await addParticipantsToExperiment(
      manager,
      'experiment',
      ['existing', 'new', 'new'],
      'researcher@example.org',
    );
    expect(added).toBe(1);
    const interactions = manager.saved
      .filter((item): item is Interaction => item instanceof Interaction)
      .filter((item, index, list) => list.indexOf(item) === index);
    expect(
      interactions.map((item) => [item.participant.id, item.name, item.order]),
    ).toEqual([
      ['new', 'Main', 0],
      ['new', 'Second', 1],
    ]);
    // only the join table changes: the Experiment itself is not saved again
    expect(manager.linked).toEqual([
      {
        relation: 'participants',
        of: experiment,
        add: [expect.objectContaining({ id: 'new' })],
      },
    ]);
    expect(manager.saved).not.toContain(experiment);
  });

  it('does nothing for participants already in the Experiment', async () => {
    const { manager } = setUp();
    expect(
      await addParticipantsToExperiment(
        manager,
        'experiment',
        ['existing'],
        'a@b.c',
      ),
    ).toBe(0);
    expect(manager.saved).toEqual([]);
    expect(manager.linked).toEqual([]);
  });

  it('adds the first ones to an Experiment, whatever it lacks', async () => {
    const { manager, experiment } = setUp();
    Object.assign(experiment, { participants: undefined });
    const links = experiment.interactionTemplates;
    const nothing = { order: 2, interactionTemplate: null };
    const gone = { order: 3, interactionTemplate: { id: 'nowhere' } };
    for (const [interactionTemplates, made] of [
      [undefined, 0],
      [[nothing, gone], 0],
      [[nothing, gone, ...links], 2],
    ] as const) {
      manager.saved.length = 0;
      Object.assign(experiment, { interactionTemplates });
      expect(
        await addParticipantsToExperiment(
          manager,
          'experiment',
          ['new'],
          'a@b.c',
        ),
      ).toBe(1);
      const interactions = manager.saved.filter(
        (item) => item instanceof Interaction,
      );
      expect(new Set(interactions).size).toBe(made);
    }
  });

  it('refuses unknown experiments and participants', async () => {
    const { manager } = setUp();
    await expect(
      addParticipantsToExperiment(manager, 'nope', ['new'], 'a@b.c'),
    ).rejects.toThrow('Experiment not found.');
    await expect(
      addParticipantsToExperiment(manager, 'experiment', ['ghost'], 'a@b.c'),
    ).rejects.toThrow('Some participants were not found.');
  });
});
