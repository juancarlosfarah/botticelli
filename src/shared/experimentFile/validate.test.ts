// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { EXPERIMENT_FILE_SCHEMA_VERSION, slugKey } from './format';
import { parseExperimentFile, validateExperimentFile } from './validate';

const minimal = (): Record<string, unknown> => ({
  format: 'botticelli-experiment',
  schemaVersion: 1,
  experiment: { name: 'Pilot', interactions: ['main'] },
  interviewers: [
    { key: 'interviewer', name: 'Interviewer', prompt: 'Be brief.' },
  ],
  exchanges: [
    {
      key: 'open',
      name: 'Open',
      cue: 'How was it?',
      interviewer: 'interviewer',
      triggers: { replies: 3 },
    },
  ],
  interactions: [{ key: 'main', name: 'Main', exchanges: ['open'] }],
});

/** A file that has every field, each with a value of its own. */
const complete = (): Record<string, unknown> => ({
  format: 'botticelli-experiment',
  schemaVersion: 1,
  exportedAt: '2026-12-24T09:00:00.000Z',
  generator: { name: 'Botticelli', version: '1.0.0' },
  experiment: {
    id: 'id-1',
    name: 'Walks',
    description: 'About walks.',
    prompt: 'It is winter.',
    interactions: ['main'],
  },
  interviewers: [
    {
      key: 'interviewer',
      id: 'id-2',
      name: 'Ines',
      prompt: 'Be brief.',
      model: {
        provider: 'openai-compatible',
        model: 'llama3.1',
        parameters: { temperature: 0.5, topP: 0.9, maxTokens: 100 },
        baseUrl: 'http://localhost:11434/v1',
      },
    },
  ],
  evaluators: [{ key: 'judge', id: 'id-3', name: 'Jo', prompt: 'Be strict.' }],
  criteria: [
    {
      key: 'place',
      id: 'id-4',
      name: 'Place',
      description: 'Where it was.',
      criterion: 'Did they say where they were?',
      evaluator: 'judge',
    },
  ],
  exchanges: [
    {
      key: 'open',
      id: 'id-5',
      name: 'Open',
      description: 'The way.',
      cue: 'How was it?',
      prompt: 'Ask about the way.',
      inputType: 'voice',
      interviewer: 'interviewer',
      triggers: { replies: 3, seconds: 90, criteria: ['place'] },
      replyLimit: 5,
      messageOnComplete: 'Thank you.',
      messageOnReplyLimit: 'That is enough.',
    },
  ],
  interactions: [
    {
      key: 'main',
      id: 'id-6',
      name: 'Main',
      description: 'One walk.',
      prompt: 'Be kind.',
      participantInstructions: 'Welcome.',
      participantInstructionsOnComplete: 'Goodbye.',
      exchanges: ['open'],
    },
  ],
  participants: [
    {
      key: 'P01',
      id: 'id-7',
      kind: 'human',
      name: 'Robin',
      description: 'Walks a lot.',
      prompt: 'They live by a lake.',
    },
    {
      key: 'S01',
      id: 'id-8',
      kind: 'artificial',
      name: 'Sam',
      description: 'Walks a little.',
      prompt: 'They live in a town.',
    },
  ],
  sessions: [{ participant: 'P01', interactions: [] }],
});

/** The complete file with another value in one place, or with none. */
const withValue = (path: string, value: unknown): Record<string, unknown> => {
  const file = complete();
  const steps = path.split(/[.[\]]+/).filter(Boolean);
  const last = steps.pop() as string;
  const parent = steps.reduce(
    (at, step) => at[step] as Record<string, unknown>,
    file,
  );
  if (value === undefined) delete parent[last];
  else parent[last] = value;
  return file;
};

const errorsOf = (value: unknown): string[] => {
  const result = validateExperimentFile(value);
  return result.ok ? [] : result.errors;
};

const REQUIRED = [
  'experiment.name',
  'interviewers[0].name',
  'evaluators[0].name',
  'exchanges[0].name',
  'interactions[0].name',
];
const OPTIONAL = [
  'experiment.description',
  'experiment.prompt',
  'interviewers[0].prompt',
  'evaluators[0].prompt',
  'criteria[0].name',
  'criteria[0].description',
  'exchanges[0].description',
  'exchanges[0].cue',
  'exchanges[0].prompt',
  'exchanges[0].messageOnComplete',
  'exchanges[0].messageOnReplyLimit',
  'interactions[0].description',
  'interactions[0].prompt',
  'interactions[0].participantInstructions',
  'interactions[0].participantInstructionsOnComplete',
  'participants[0].name',
  'participants[0].description',
  'participants[0].prompt',
];

describe('validateExperimentFile', () => {
  it('fills in what a hand-written file leaves out', () => {
    const result = validateExperimentFile(minimal());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.file.evaluators).toEqual([]);
    expect(result.file.criteria).toEqual([]);
    expect(result.file.experiment).toEqual({
      name: 'Pilot',
      description: '',
      prompt: '',
      interactions: ['main'],
    });
    expect(result.file.exchanges[0]).toEqual({
      key: 'open',
      name: 'Open',
      description: '',
      cue: 'How was it?',
      prompt: '',
      inputType: 'text',
      interviewer: 'interviewer',
      triggers: { replies: 3 },
      messageOnComplete: '',
      messageOnReplyLimit: '',
    });
    expect(result.file.interviewers[0].model).toBeUndefined();
    expect(result.file).not.toHaveProperty('sessions');
  });

  it('keeps every field as it is', () => {
    expect(validateExperimentFile(complete())).toStrictEqual({
      ok: true,
      file: complete(),
    });
  });

  it.each([...REQUIRED, ...OPTIONAL])('takes only a text as %s', (path) => {
    expect(errorsOf(withValue(path, 7))).toEqual([`${path}: must be a string`]);
  });

  it.each(REQUIRED)('asks for %s', (path) => {
    for (const nothing of [undefined, null]) {
      expect(errorsOf(withValue(path, nothing))).toEqual([
        `${path}: is required`,
      ]);
    }
    // an empty one is a text, too
    expect(errorsOf(withValue(path, ''))).toEqual([]);
  });

  it.each(OPTIONAL)('takes no %s for an empty one', (path) => {
    for (const nothing of [undefined, null]) {
      expect(validateExperimentFile(withValue(path, nothing))).toStrictEqual({
        ok: true,
        file: withValue(path, ''),
      });
    }
  });

  it('asks for something that a criterion can be judged by', () => {
    const path = 'criteria[0].criterion';
    const empty = `${path}: must not be empty`;
    expect(errorsOf(withValue(path, null))).toEqual([
      `${path}: is required`,
      empty,
    ]);
    expect(errorsOf(withValue(path, 7))).toEqual([
      `${path}: must be a string`,
      empty,
    ]);
    expect(errorsOf(withValue(path, ' '))).toEqual([empty]);
  });

  it.each([
    ['exportedAt', 5],
    ['generator', 'Botticelli'],
    ['generator.name', 5],
    ['generator.version', 5],
    ['experiment.id', 5],
    ['experiment.id', ''],
  ])('leaves out %s if it is %j', (path, value) => {
    const left = path.startsWith('generator') ? 'generator' : path;
    expect(validateExperimentFile(withValue(path, value))).toStrictEqual({
      ok: true,
      file: withValue(left, undefined),
    });
  });

  it.each([
    'interviewers[0].model',
    'interviewers[0].model.parameters',
    'interviewers[0].model.parameters.temperature',
    'interviewers[0].model.parameters.topP',
    'interviewers[0].model.parameters.maxTokens',
    'interviewers[0].model.baseUrl',
    'exchanges[0].triggers.replies',
    'exchanges[0].triggers.seconds',
    'exchanges[0].triggers.criteria',
    'exchanges[0].replyLimit',
  ])('needs no %s', (path) => {
    for (const nothing of [undefined, null]) {
      expect(validateExperimentFile(withValue(path, nothing))).toStrictEqual({
        ok: true,
        file: withValue(path, undefined),
      });
    }
  });

  it('knows several ways to say that there is nothing', () => {
    // an Exchange that nothing completes, and a model with its own settings
    for (const nothing of [undefined, null, {}]) {
      expect(
        validateExperimentFile(withValue('exchanges[0].triggers', nothing)),
      ).toStrictEqual({
        ok: true,
        file: withValue('exchanges[0].triggers', {}),
      });
    }
    const parameters = 'interviewers[0].model.parameters';
    expect(validateExperimentFile(withValue(parameters, {}))).toStrictEqual({
      ok: true,
      file: withValue(parameters, undefined),
    });
    // lists
    const file = { ...minimal(), evaluators: null, criteria: null };
    expect(validateExperimentFile(file)).toMatchObject({
      ok: true,
      file: { evaluators: [], criteria: [] },
    });
  });

  it.each([
    ['interviewers[0].model.model', ' ', 'must be a model ID'],
    ['interviewers[0].model.model', 5, 'must be a model ID'],
    ['interviewers[0].model.parameters.temperature', '1', 'from 0 to 2'],
    ['interviewers[0].model.parameters.temperature', -0.1, 'from 0 to 2'],
    ['interviewers[0].model.parameters.temperature', 2.1, 'from 0 to 2'],
    ['interviewers[0].model.parameters.topP', 1.1, 'from 0 to 1'],
    ['interviewers[0].model.parameters.maxTokens', '5', 'whole number from 1'],
    ['interviewers[0].model.parameters.maxTokens', 1.5, 'whole number from 1'],
    ['interviewers[0].model.parameters.maxTokens', 0, 'whole number from 1'],
    ['interviewers[0].model.baseUrl', 'nowhere', 'is not a valid URL'],
    ['criteria[0].evaluator', 'interviewer', 'one of the evaluators'],
    ['exchanges[0].triggers.replies', '3', 'a whole number, 0 or more'],
    ['exchanges[0].triggers.replies', 1.5, 'a whole number, 0 or more'],
    ['exchanges[0].triggers.seconds', -1, 'a whole number, 0 or more'],
    ['exchanges[0].triggers.criteria', 'place', 'must be an array'],
    ['interactions[0].exchanges', 'open', 'must be an array'],
    ['experiment.interactions', 'main', 'must be an array'],
    ['participants[0].kind', 'robot', 'must be "human" or "artificial"'],
    ['interviewers[0].key', 5, 'must be a short name'],
    ['interviewers[0]', null, 'must be an object'],
  ])('does not take %s from %j', (path, value, reason) => {
    const [error, ...others] = errorsOf(withValue(path, value));
    expect(error.startsWith(`${path}: `)).toBe(true);
    expect(error).toContain(reason);
    // without the Interviewer, their key means nothing
    if (!path.startsWith('interviewers[0]') || path.includes('model')) {
      expect(others).toEqual([]);
    }
  });

  it.each(['interviewers', 'participants', 'sessions'])(
    'takes only a list of %s',
    (name) => {
      expect(errorsOf(withValue(name, 'none'))[0]).toBe(
        `$.${name}: must be an array`,
      );
    },
  );

  it('takes the numbers at the ends of each range', () => {
    const parameters = 'interviewers[0].model.parameters';
    for (const values of [
      { temperature: 0, topP: 0, maxTokens: 1 },
      { temperature: 2, topP: 1, maxTokens: 1 },
    ]) {
      const file = withValue(parameters, values);
      expect(validateExperimentFile(file)).toStrictEqual({ ok: true, file });
    }
  });

  it('ignores spaces around the name of a model', () => {
    const path = 'interviewers[0].model.model';
    expect(validateExperimentFile(withValue(path, ' llama3.1 '))).toEqual({
      ok: true,
      file: complete(),
    });
  });

  it('rejects files of another format or a newer version', () => {
    expect(errorsOf([])).toEqual(['The file does not contain a JSON object.']);
    expect(errorsOf({ ...minimal(), format: 'other' })[0]).toMatch(
      /not a Botticelli experiment file/,
    );
    expect(
      errorsOf({
        ...minimal(),
        schemaVersion: EXPERIMENT_FILE_SCHEMA_VERSION + 1,
      })[0],
    ).toMatch(/Update Botticelli/);
    for (const schemaVersion of ['1', 1.5, 0, undefined]) {
      expect(errorsOf({ ...minimal(), schemaVersion })).toEqual([
        'schemaVersion: must be a whole number from 1.',
      ]);
    }
  });

  it('checks every reference between components', () => {
    const file = minimal();
    file.exchanges = [
      {
        key: 'open',
        name: 'Open',
        interviewer: 'nobody',
        triggers: { criteria: ['missing'] },
      },
    ];
    file.interactions = [
      { key: 'main', name: 'Main', exchanges: ['open', 'gone'] },
    ];
    file.experiment = { name: 'Pilot', interactions: ['main', 'other'] };
    expect(errorsOf(file)).toEqual([
      'exchanges[0].interviewer: must be the key of one of the interviewers',
      'exchanges[0].triggers.criteria[0]: must be the key of one of the criteria',
      'interactions[0].exchanges[1]: must be the key of one of the exchanges',
      'experiment.interactions[1]: must be the key of one of the interactions',
    ]);
  });

  it('rejects duplicate and malformed keys', () => {
    const file = minimal();
    file.interviewers = [
      { key: 'a', name: 'A' },
      { key: 'a', name: 'B' },
      { key: ' spaced', name: 'C' },
      { key: 'spaced out', name: 'D' },
      { key: 'x'.repeat(100), name: 'E' },
      { key: 'x'.repeat(101), name: 'F' },
    ];
    file.exchanges = [];
    file.interactions = [];
    file.experiment = { name: 'Pilot' };
    expect(errorsOf(file)).toEqual([
      'interviewers[1].key: "a" is used twice',
      ...[2, 3, 5].map(
        (index) =>
          `interviewers[${index}].key: must be a short name of letters, digits, ".", "_" or "-"`,
      ),
    ]);
  });

  it('checks models and settings', () => {
    const file = minimal();
    file.interviewers = [
      { key: 'a', name: 'A', model: { provider: 'acme', model: 'x' } },
      {
        key: 'b',
        name: 'B',
        model: {
          provider: 'openai',
          model: 'gpt-4o',
          parameters: { temperature: 3, maxTokens: 0.5 },
          baseUrl: 'http://localhost:1234/v1',
        },
      },
      {
        key: 'c',
        name: 'C',
        model: {
          provider: 'openai-compatible',
          model: 'llama3.1',
          parameters: { temperature: 0.2 },
          baseUrl: 'http://localhost:11434/v1/',
        },
      },
    ];
    file.exchanges = [
      {
        key: 'open',
        name: 'Open',
        inputType: 'video',
        triggers: { replies: -1 },
      },
    ];
    file.interactions = [];
    file.experiment = { name: 'Pilot' };
    expect(errorsOf(file)).toEqual([
      'interviewers[0].model.provider: must be "openai", "anthropic", "google" or "openai-compatible"',
      'interviewers[1].model.parameters.temperature: must be a number from 0 to 2',
      'interviewers[1].model.parameters.maxTokens: must be a whole number from 1',
      'interviewers[1].model.baseUrl: is only used with "openai-compatible"',
      'exchanges[0].inputType: must be one of text, voice, scale',
      'exchanges[0].triggers.replies: must be a whole number, 0 or more',
    ]);

    file.interviewers = [(file.interviewers as unknown[])[2]];
    file.exchanges = [];
    const result = validateExperimentFile(file);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.file.interviewers[0].model).toEqual({
        provider: 'openai-compatible',
        model: 'llama3.1',
        parameters: { temperature: 0.2 },
        baseUrl: 'http://localhost:11434/v1',
      });
    }
  });

  it('names everything that is not an object', () => {
    const settings = { provider: 'openai-compatible', model: 'llama3.1' };
    expect(
      errorsOf({
        format: 'botticelli-experiment',
        schemaVersion: 1,
        experiment: 'Pilot',
        interviewers: [
          'Interviewer',
          { key: 'a', name: 'A', model: 'gpt-4o' },
          { key: 'b', name: 'B', model: { ...settings, parameters: 1 } },
          { key: 'c', name: 'C', model: { ...settings, baseUrl: 11434 } },
        ],
        exchanges: [{ key: 'open', name: 'Open', triggers: 'after a while' }],
        sessions: ['P01'],
      }),
    ).toEqual([
      'interviewers[0]: must be an object',
      'interviewers[1].model: must be an object',
      'interviewers[2].model.parameters: must be an object',
      'interviewers[3].model.baseUrl: must be a URL',
      'exchanges[0].triggers: must be an object',
      'experiment: is required and must be an object',
      'sessions[0]: must be an object',
    ]);
  });

  it('treats a zero count as no condition', () => {
    const file = minimal();
    file.exchanges = [
      {
        key: 'open',
        name: 'Open',
        interviewer: null,
        triggers: { replies: 0, seconds: 90 },
        replyLimit: 0,
      },
    ];
    const result = validateExperimentFile(file);
    expect(result.ok && result.file.exchanges[0]).toMatchObject({
      interviewer: null,
      triggers: { seconds: 90 },
    });
    expect(result.ok && result.file.exchanges[0]).not.toHaveProperty(
      'replyLimit',
    );
  });

  it('checks the participants that sessions refer to', () => {
    const file = minimal();
    file.participants = [
      { key: 'P01', kind: 'human', name: 'P01' },
      { key: 'S01', kind: 'artificial', name: 'S01' },
    ];
    file.sessions = [
      { participant: 'P01', interactions: [] },
      { participant: 'S01', interactions: [] },
    ];
    expect(errorsOf(file)).toEqual([]);
    file.sessions = [
      { participant: 'P01' },
      { participant: 'P02', interactions: [] },
    ];
    expect(errorsOf(file)).toEqual([
      'sessions[0].interactions: must be an array',
      'sessions[1].participant: must be the key of one of the participants',
    ]);
  });

  it('stops listing errors after fifty', () => {
    const file = minimal();
    file.interviewers = Array.from({ length: 80 }, () => ({ key: '!' }));
    expect(errorsOf(file)).toHaveLength(50);
  });
});

describe('parseExperimentFile', () => {
  it('reports text that is not JSON', () => {
    expect(parseExperimentFile('{')).toEqual({
      ok: false,
      errors: ['The file is not valid JSON.'],
    });
    expect(parseExperimentFile(JSON.stringify(minimal())).ok).toBe(true);
    // as some editors on Windows save it
    expect(parseExperimentFile(`\uFEFF${JSON.stringify(minimal())}`).ok).toBe(
      true,
    );
    // the same character means something else in the middle of a text
    const file = withValue('experiment.name', 'Wal\uFEFFks');
    expect(parseExperimentFile(JSON.stringify(file))).toEqual({
      ok: true,
      file,
    });
  });
});

describe('slugKey', () => {
  it('makes short keys from names', () => {
    expect(slugKey('Self Touch (Likert Scale)', 'x')).toBe(
      'self-touch-likert-scale',
    );
    expect(slugKey('École — Ça va?', 'x')).toBe('ecole-ca-va');
    expect(slugKey('???', 'exchange-3')).toBe('exchange-3');
    expect(slugKey('a'.repeat(80), 'x')).toHaveLength(60);
    // no dash at the end, wherever it is cut
    expect(slugKey(`-- ${'a'.repeat(59)} b --`, 'x')).toBe('a'.repeat(59));
  });
});
