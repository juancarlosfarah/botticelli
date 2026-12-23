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

const errorsOf = (value: unknown): string[] => {
  const result = validateExperimentFile(value);
  return result.ok ? [] : result.errors;
};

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
    expect(errorsOf({ ...minimal(), schemaVersion: '1' })[0]).toMatch(
      /schemaVersion/,
    );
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
    ];
    file.exchanges = [];
    file.interactions = [];
    file.experiment = { name: 'Pilot' };
    expect(errorsOf(file)).toEqual([
      'interviewers[1].key: "a" is used twice',
      'interviewers[2].key: must be a short name of letters, digits, ".", "_" or "-"',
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
    file.participants = [{ key: 'P01', kind: 'human', name: 'P01' }];
    file.sessions = [
      { participant: 'P01', interactions: [] },
      { participant: 'P02', interactions: [] },
    ];
    expect(errorsOf(file)).toEqual([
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
  });
});
