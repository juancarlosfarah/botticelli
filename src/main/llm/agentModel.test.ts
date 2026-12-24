// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { modelColumnsFrom } from './agentModel';

describe('modelColumnsFrom', () => {
  it('changes nothing if no provider is given', () => {
    expect(modelColumnsFrom({})).toBeUndefined();
    expect(modelColumnsFrom({ provider: null, model: 'x' })).toBeUndefined();
  });

  it('fills every column, so that nothing of an earlier choice remains', () => {
    expect(modelColumnsFrom({ provider: 'anthropic', model: 'x' })).toEqual({
      provider: 'anthropic',
      model: 'x',
      parameters: {},
      baseUrl: null,
    });
    expect(
      modelColumnsFrom({
        provider: 'openai-compatible',
        model: 'llama3.1',
        parameters: { temperature: '0.5', topP: '' },
        baseUrl: 'http://localhost:11434/v1/',
      }),
    ).toEqual({
      provider: 'openai-compatible',
      model: 'llama3.1',
      parameters: { temperature: 0.5 },
      baseUrl: 'http://localhost:11434/v1',
    });
  });

  it('refuses what no model could be asked with', () => {
    expect(() => modelColumnsFrom({ provider: 'nobody' })).toThrow(
      'Unknown language model provider: nobody',
    );
    expect(() =>
      modelColumnsFrom({
        provider: 'openai',
        parameters: { temperature: 2.1 },
      }),
    ).toThrow('Temperature must be a number from 0 to 2.');
    expect(() =>
      modelColumnsFrom({ provider: 'openai-compatible', baseUrl: 'nowhere' }),
    ).toThrow('The base URL is not a valid URL.');
  });
});
