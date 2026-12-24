// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';

import schema from '../../../docs/schema/botticelli-experiment-1.schema.json';
import example from '../../../examples/riph-case-study.botticelli.json';
import type { ExperimentFile } from '../../shared/experimentFile/format';
import { validateExperimentFile } from '../../shared/experimentFile/validate';
import {
  AgentNode,
  ExchangeTemplateNode,
  ExperimentNode,
  InteractionTemplateNode,
  TriggerNode,
  buildExperimentFile,
} from './buildExperimentFile';
import { AgentPlan, ImportPlan, planExperimentImport } from './planImport';

const ajv = new Ajv({ allErrors: true, extendRefs: true });
const matchesSchema = ajv.compile(schema);
const schemaErrors = (value: unknown): string =>
  matchesSchema(value) ? '' : ajv.errorsText(matchesSchema.errors);

const validated = (value: unknown): ExperimentFile => {
  const result = validateExperimentFile(value);
  if (!result.ok) {
    throw new Error(result.errors.join('\n'));
  }
  return result.file;
};

/** Removes the IDs and export details that an import does not keep. */
const withoutIds = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withoutIds);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !['id', 'exportedAt', 'generator'].includes(key))
        .map(([key, item]) => [key, withoutIds(item)]),
    );
  }
  return value;
};

/** What applyImportPlan saves, as the entities it would load back. */
function nodesFromPlan(plan: ImportPlan): ExperimentNode {
  const agent =
    (kind: string) =>
    (item: AgentPlan): [string, AgentNode] => [
      item.key,
      {
        id: `${kind}:${item.key}`,
        name: item.name,
        description: item.description,
        ...(item.model ?? {}),
      },
    ];
  const interviewers = new Map(plan.interviewers.map(agent('interviewer')));
  const evaluators = new Map(plan.evaluators.map(agent('evaluator')));
  const triggers = new Map<string, TriggerNode>(
    plan.triggers.map((item) => [
      item.key,
      {
        id: `trigger:${item.key}`,
        name: item.name,
        description: item.description,
        criteria: item.criteria,
        evaluator: evaluators.get(item.evaluator),
      },
    ]),
  );
  const exchanges = new Map<string, ExchangeTemplateNode>(
    plan.exchangeTemplates.map(
      ({ key, assistant, triggers: keys, ...rest }) => [
        key,
        {
          id: `exchange:${key}`,
          ...rest,
          assistant: assistant ? interviewers.get(assistant) : null,
          triggers: keys.map((item) => triggers.get(item) as TriggerNode),
        },
      ],
    ),
  );
  const interactions = new Map<string, InteractionTemplateNode>(
    plan.interactionTemplates.map(({ key, exchangeTemplates, ...rest }) => [
      key,
      {
        id: `interaction:${key}`,
        ...rest,
        exchangeTemplates: exchangeTemplates.map((item, order) => ({
          order,
          exchangeTemplate: exchanges.get(item),
        })),
      },
    ]),
  );
  return {
    id: 'experiment:1',
    name: plan.experiment.name,
    description: plan.experiment.description,
    modelInstructions: plan.experiment.modelInstructions,
    // stored in reverse, to check that the order column is what counts
    interactionTemplates: plan.experiment.interactionTemplates
      .map((item, order) => ({
        order,
        interactionTemplate: interactions.get(item),
      }))
      .reverse(),
    participants: [],
    interactions: [],
  };
}

describe('the case-study example', () => {
  const file = validated(example);

  it('is a valid experiment file', () => {
    expect(schemaErrors(example)).toBe('');
  });

  it('has the structure of the case study', () => {
    expect(file.experiment.interactions).toEqual([
      'robot-questionnaire-habituation',
      'robot-questionnaire-synchronous',
      'robot-questionnaire-asynchronous',
    ]);
    const byKey = new Map(file.interactions.map((item) => [item.key, item]));
    const exchanges = new Map(file.exchanges.map((item) => [item.key, item]));
    const replies = (key: string): (number | undefined)[] =>
      (byKey.get(key)?.exchanges ?? []).map(
        (item) => exchanges.get(item)?.triggers.replies,
      );
    // a familiarization Interaction of three Exchanges, then two Interactions
    // of nine, with Triggers at 6, 4 and 1 replies
    expect(replies('robot-questionnaire-habituation')).toEqual([3, 2, 1]);
    for (const key of [
      'robot-questionnaire-synchronous',
      'robot-questionnaire-asynchronous',
    ]) {
      expect(replies(key)).toEqual([6, 4, 4, 4, 4, 1, 1, 1, 1]);
    }
    expect(
      file.exchanges.filter((item) => item.inputType === 'scale'),
    ).toHaveLength(5);
    // no LLM-judged Triggers, and only these prompt layers
    expect(file.criteria).toEqual([]);
    expect(file.experiment.prompt).toBe('');
    expect(file.interviewers).toHaveLength(1);
    expect(file.interviewers[0].model).toEqual({
      provider: 'openai',
      model: 'gpt-4o-2024-05-13',
    });
    expect(file).not.toHaveProperty('participants');
  });

  it('survives an import and an export unchanged', () => {
    const plan = planExperimentImport(file);
    const exported = buildExperimentFile(
      nodesFromPlan(plan),
      {},
      {
        name: 'Botticelli',
        version: '0.0.0',
      },
    );
    expect(schemaErrors(exported)).toBe('');
    expect(withoutIds(exported)).toEqual(withoutIds(file));
  });
});

describe('planExperimentImport', () => {
  it('maps the file to the entities to create', () => {
    const plan = planExperimentImport(validated(example));
    expect(plan.interviewers).toEqual([
      expect.objectContaining({
        key: 'interviewer',
        name: 'Interviewer',
        model: {
          provider: 'openai',
          model: 'gpt-4o-2024-05-13',
          parameters: {},
          baseUrl: null,
        },
      }),
    ]);
    const likert = plan.exchangeTemplates.find(
      (item) => item.key === 'agency-likert-scale',
    );
    expect(likert).toMatchObject({
      inputType: 'scale',
      softLimit: 1,
      hardLimit: 1,
      timeLimit: 0,
      assistant: 'interviewer',
      triggers: [],
      participantInstructionsOnComplete:
        'This exchange has been marked as completed. Please click **Done**.',
      participantInstructionsOnHardComplete: '',
    });
    expect(plan.notices).toEqual([]);
  });

  it('maps every kind of Trigger', () => {
    const plan = planExperimentImport(
      validated({
        format: 'botticelli-experiment',
        schemaVersion: 1,
        experiment: { name: 'Triggers', interactions: ['main'] },
        evaluators: [
          { key: 'judge', name: 'Judge', prompt: 'Answer Yes or No.' },
        ],
        criteria: [
          {
            key: 'location',
            name: 'Location',
            criterion: 'The participant said where the presence was.',
            evaluator: 'judge',
          },
        ],
        exchanges: [
          {
            key: 'presence',
            name: 'Presence',
            triggers: { replies: 8, seconds: 120, criteria: ['location'] },
            replyLimit: 12,
          },
        ],
        interactions: [{ key: 'main', name: 'Main', exchanges: ['presence'] }],
      }),
    );
    expect(plan.triggers).toEqual([
      {
        key: 'location',
        name: 'Location',
        description: '',
        criteria: 'The participant said where the presence was.',
        evaluator: 'judge',
      },
    ]);
    expect(plan.exchangeTemplates[0]).toMatchObject({
      softLimit: 8,
      timeLimit: 120,
      hardLimit: 12,
      assistant: null,
      triggers: ['location'],
    });
    // and back again
    const exported = buildExperimentFile(nodesFromPlan(plan));
    expect(exported.exchanges[0].triggers).toEqual({
      replies: 8,
      seconds: 120,
      criteria: ['location'],
    });
    expect(exported.criteria[0].evaluator).toBe('judge');
    expect(exported.evaluators.map((item) => item.prompt)).toEqual([
      'Answer Yes or No.',
    ]);
    expect(schemaErrors(exported)).toBe('');
  });

  it('says what it leaves out', () => {
    const file = validated({
      ...example,
      participants: [{ key: 'P01', kind: 'human', name: 'P01' }],
      sessions: [{ participant: 'P01', interactions: [] }],
    });
    expect(planExperimentImport(file).notices).toEqual([
      'Only the configuration was imported, not the conversations of the 1 participant in this file.',
    ]);
    expect(
      planExperimentImport({ ...file, sessions: undefined }).notices,
    ).toEqual([
      'Only the configuration was imported, not the 1 participant listed in this file.',
    ]);
  });
});

// ---- export of an experiment that has been run

const interviewer: AgentNode = {
  id: 'agent-interviewer',
  name: 'Interviewer',
  description: 'Ask short questions.',
  type: 'ArtificialAssistant',
  provider: 'anthropic',
  model: 'claude-opus-5-5',
  parameters: { temperature: 0.7 },
  // fields the file must never carry
  ...{ email: 'researcher@example.org', apiKey: 'sk-ant-test-0123456789' },
};

const legacyInterviewer: AgentNode = {
  id: 'agent-legacy',
  name: 'Interviewer',
  description: 'An Interviewer from before models could be chosen.',
  type: 'ArtificialAssistant',
};

const open: ExchangeTemplateNode = {
  id: 'template-open',
  name: 'Open',
  description: '',
  instructions: 'Ask follow-up questions.',
  cue: 'How was it?',
  inputType: 'text',
  softLimit: 2,
  hardLimit: 0,
  timeLimit: 0,
  participantInstructionsOnComplete: 'Done.',
  participantInstructionsOnHardComplete: '',
  assistant: interviewer,
  triggers: [],
};

const rating: ExchangeTemplateNode = {
  ...open,
  id: 'template-rating',
  name: 'Open',
  cue: 'On a scale of 1–7…',
  inputType: 'scale',
  softLimit: 1,
  hardLimit: 1,
  assistant: legacyInterviewer,
};

const interactionTemplate: InteractionTemplateNode = {
  id: 'template-main',
  name: 'Main',
  description: 'After the task.',
  modelInstructions: 'Interview the participant.',
  participantInstructions: 'Click Start.',
  participantInstructionsOnComplete: 'Thank you.',
  exchangeTemplates: [
    { order: 1, exchangeTemplate: rating },
    { order: 0, exchangeTemplate: open },
  ],
};

const alice: AgentNode = {
  id: 'agent-alice',
  name: 'Alice Example',
  description: 'Recruited on campus.',
  modelInstructions: '',
  type: 'HumanParticipant',
};

const simulated: AgentNode = {
  id: 'agent-sim',
  name: 'Simulated participant',
  description: '',
  modelInstructions: 'You are a curious adult.',
  type: 'ArtificialParticipant',
};

const ranExperiment = (): ExperimentNode => ({
  id: 'experiment-1',
  name: 'Pilot',
  description: '',
  modelInstructions: 'This is a pilot.',
  interactionTemplates: [{ order: 0, interactionTemplate }],
  participants: [alice, simulated],
  interactions: [
    {
      ...interactionTemplate,
      id: 'interaction-alice',
      order: 0,
      started: true,
      completed: true,
      startedAt: new Date('2026-03-02T10:00:00Z'),
      completedAt: '2026-03-02T10:05:00.000Z',
      participant: alice,
      template: { id: 'template-main' },
      exchanges: [
        {
          ...rating,
          id: 'exchange-alice-2',
          template: { id: 'template-rating' },
          order: 1,
          started: true,
          completed: true,
          completedBy: 'replies',
          messages: [
            {
              id: 'm4',
              content: '5',
              inputType: 'scale',
              createdAt: '2026-03-02T10:04:00.000Z',
              sender: alice,
              keyPressEvents: [],
            },
          ],
        },
        {
          ...open,
          id: 'exchange-alice-1',
          // edited after the session was created
          instructions: 'Ask one follow-up question.',
          template: { id: 'template-open' },
          order: 0,
          started: true,
          completed: true,
          dismissed: true,
          startedAt: '2026-03-02T10:00:01.000Z',
          completedAt: '2026-03-02T10:03:00.000Z',
          dismissedAt: '2026-03-02T10:03:30.000Z',
          completedBy: 'replies',
          messages: [
            {
              id: 'm2',
              content: 'It felt odd.',
              inputType: 'text',
              createdAt: '2026-03-02T10:01:00.000Z',
              sender: 'agent-alice',
              keyPressEvents: [
                { key: 'd', timestamp: 1200.5, timeOrigin: 1772445600000 },
                { key: 'I', timestamp: 1000.25, timeOrigin: 1772445600000 },
              ],
            },
            {
              id: 'm1',
              content: 'How was it?',
              createdAt: '2026-03-02T10:00:00.000Z',
              sender: interviewer,
            },
            {
              id: 'm3',
              content: 'Odd in what way?',
              createdAt: '2026-03-02T10:02:00.000Z',
              sender: interviewer,
              generation: {
                provider: 'anthropic',
                model: 'claude-opus-5-5',
                parameters: { temperature: 0.7 },
                layers: [],
                historyMessageIds: ['m1', 'm2'],
                requestedAt: '2026-03-02T10:01:01.000Z',
                respondedAt: '2026-03-02T10:01:03.000Z',
              },
            },
          ],
        },
      ],
    },
  ],
});

describe('buildExperimentFile', () => {
  it('exports the configuration only, unless asked for more', () => {
    const file = buildExperimentFile(
      ranExperiment(),
      {},
      undefined,
      new Date(0),
    );
    expect(schemaErrors(file)).toBe('');
    expect(file.exportedAt).toBe('1970-01-01T00:00:00.000Z');
    expect(file).not.toHaveProperty('participants');
    expect(file).not.toHaveProperty('sessions');
    // Exchanges in their order, with keys unique within the file
    expect(file.interactions[0].exchanges).toEqual(['open', 'open-2']);
    expect(file.exchanges.map((item) => item.inputType)).toEqual([
      'text',
      'scale',
    ]);
    expect(file.exchanges[1]).toMatchObject({
      triggers: { replies: 1 },
      replyLimit: 1,
      interviewer: 'interviewer-2',
    });
    // a model of its own, or none
    expect(file.interviewers).toEqual([
      {
        key: 'interviewer',
        id: 'agent-interviewer',
        name: 'Interviewer',
        prompt: 'Ask short questions.',
        model: {
          provider: 'anthropic',
          model: 'claude-opus-5-5',
          parameters: { temperature: 0.7 },
        },
      },
      {
        key: 'interviewer-2',
        id: 'agent-legacy',
        name: 'Interviewer',
        prompt: 'An Interviewer from before models could be chosen.',
      },
    ]);
    expect(file.experiment.prompt).toBe('This is a pilot.');
  });

  it('exports conversations, with keystrokes when asked', () => {
    const file = buildExperimentFile(ranExperiment(), { sessions: true });
    expect(schemaErrors(file)).toBe('');
    expect(file.participants).toEqual([
      {
        key: 'alice-example',
        id: 'agent-alice',
        kind: 'human',
        name: 'Alice Example',
        description: 'Recruited on campus.',
        prompt: '',
      },
      {
        key: 'simulated-participant',
        id: 'agent-sim',
        kind: 'artificial',
        name: 'Simulated participant',
        description: '',
        prompt: 'You are a curious adult.',
      },
    ]);
    // only participants who have Interactions have a session
    expect(file.sessions).toHaveLength(1);
    const [interaction] = file.sessions?.[0].interactions ?? [];
    expect(interaction).toMatchObject({
      interaction: 'main',
      started: true,
      completed: true,
      startedAt: '2026-03-02T10:00:00.000Z',
      completedAt: '2026-03-02T10:05:00.000Z',
    });
    expect(interaction).not.toHaveProperty('changes');
    const [first, second] = interaction.exchanges;
    expect(first).toMatchObject({
      exchange: 'open',
      order: 0,
      dismissed: true,
      dismissedAt: '2026-03-02T10:03:30.000Z',
      completedBy: 'replies',
      changes: { prompt: 'Ask one follow-up question.' },
    });
    expect(second).toMatchObject({ exchange: 'open-2', order: 1 });
    expect(second).not.toHaveProperty('changes');
    expect(first.messages.map((message) => [message.id, message.role])).toEqual(
      [
        ['m1', 'interviewer'],
        ['m2', 'participant'],
        ['m3', 'interviewer'],
      ],
    );
    expect(first.messages[2].generation?.historyMessageIds).toEqual([
      'm1',
      'm2',
    ]);
    expect(first.messages[1]).not.toHaveProperty('keystrokes');

    const withKeystrokes = buildExperimentFile(ranExperiment(), {
      sessions: true,
      keystrokes: true,
    });
    expect(schemaErrors(withKeystrokes)).toBe('');
    const message =
      withKeystrokes.sessions?.[0].interactions[0].exchanges[0].messages[1];
    expect(message?.keystrokes).toEqual([
      {
        key: 'I',
        timestamp: 1000.25,
        timeOrigin: 1772445600000,
        createdAt: null,
      },
      {
        key: 'd',
        timestamp: 1200.5,
        timeOrigin: 1772445600000,
        createdAt: null,
      },
    ]);
  });

  it('can replace participant names with codes', () => {
    const file = buildExperimentFile(ranExperiment(), {
      sessions: true,
      pseudonymize: true,
    });
    expect(file.participants).toEqual([
      { key: 'P01', kind: 'human', name: 'P01', description: '', prompt: '' },
      {
        key: 'P02',
        kind: 'artificial',
        name: 'P02',
        description: '',
        prompt: 'You are a curious adult.',
      },
    ]);
    expect(file.sessions?.[0].participant).toBe('P01');
    expect(JSON.stringify(file)).not.toMatch(/Alice|agent-alice|campus/);
  });

  it('leaves out criteria that nobody can judge', () => {
    const evaluator = { id: 'judge', name: 'Judge', description: 'Yes or No?' };
    const triggers = [
      {
        id: 'judged',
        name: 'Said where',
        criteria: 'The participant said where it was.',
        evaluator,
      },
      { id: 'empty', name: 'Without instructions', criteria: ' ', evaluator },
      { id: 'alone', name: 'Without an evaluator', criteria: 'It is over.' },
    ];
    const file = buildExperimentFile({
      ...ranExperiment(),
      interactionTemplates: [
        {
          order: 0,
          interactionTemplate: {
            ...interactionTemplate,
            exchangeTemplates: [
              { order: 0, exchangeTemplate: { ...open, triggers } },
            ],
          },
        },
      ],
    });
    expect(file.criteria.map(({ id }) => id)).toEqual(['judged']);
    expect(file.exchanges[0].triggers).toEqual({
      replies: 2,
      criteria: ['said-where'],
    });
    // so the app can read what it has written
    expect(validated(file).criteria).toHaveLength(1);
  });

  it('never writes e-mail addresses or API keys', () => {
    const text = JSON.stringify(
      buildExperimentFile(ranExperiment(), {
        sessions: true,
        keystrokes: true,
      }),
    );
    expect(text).not.toContain('researcher@example.org');
    expect(text).not.toContain('sk-ant-');
    expect(text).not.toMatch(/"email"|"apiKey"/);
  });
});

describe('the JSON Schema', () => {
  it('rejects what the app rejects', () => {
    for (const change of [
      { format: 'other' },
      { schemaVersion: 2 },
      { exchanges: [{ key: 'x', name: 'X', inputType: 'video' }] },
      { interviewers: [{ key: 'has space', name: 'X' }] },
      {
        interviewers: [
          { key: 'x', name: 'X', model: { provider: 'acme', model: 'm' } },
        ],
      },
    ]) {
      expect(schemaErrors({ ...example, ...change })).not.toBe('');
      expect(validateExperimentFile({ ...example, ...change }).ok).toBe(false);
    }
  });
});
