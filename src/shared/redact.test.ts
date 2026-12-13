// SPDX-FileCopyrightText: 2026 the Botticelli authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { redactSecrets, redactValue } from './redact';

describe('redactSecrets', () => {
  it.each([
    [
      'Incorrect API key provided: sk-proj-abcdefghijklmnop1234',
      'Incorrect API key provided: [redacted]',
    ],
    ['masked sk-abc1*************wxyz here', 'masked [redacted] here'],
    [
      'x-api-key sk-ant-api03-ABCDEFGHIJKLMNOP rejected',
      'x-api-key [redacted] rejected',
    ],
    [
      'GET https://example.org/v1/models?key=AIzaSyA-1234567890abcdefghijk&alt=json',
      'GET https://example.org/v1/models?key=[redacted]&alt=json',
    ],
    [
      'Authorization: Bearer abc.def.ghi-123456',
      'Authorization: Bearer [redacted]',
    ],
    ['token ghp_0123456789abcdefghijABCDEFGHIJ', 'token [redacted]'],
  ])('redacts %j', (input, expected) => {
    expect(redactSecrets(input)).toBe(expected);
  });

  it('leaves ordinary text alone', () => {
    const text =
      'The model gpt-4o-2024-05-13 is not available (task-specific).';
    expect(redactSecrets(text)).toBe(text);
  });
});

describe('redactValue', () => {
  it('redacts strings, errors and sensitive fields of logged values', () => {
    const error = new Error('401: Incorrect API key sk-proj-abcdefghijklmnop');
    const [message, redactedError, object] = [
      'key sk-ant-api03-abcdefghijkl',
      error,
      {
        provider: 'openai',
        apiKey: 'anything',
        nested: {
          headers: {
            authorization: 'Bearer x',
            note: 'AIzaSyA-1234567890abcdefghijk',
          },
        },
        list: ['sk-abcdefghijklmnop'],
      },
    ].map((value) => redactValue(value));
    expect(message).toBe('key [redacted]');
    expect((redactedError as Error).message).toBe(
      '401: Incorrect API key [redacted]',
    );
    expect(error.message).toContain('sk-proj'); // the original is untouched
    expect(object).toEqual({
      provider: 'openai',
      apiKey: '[redacted]',
      nested: { headers: { authorization: '[redacted]', note: '[redacted]' } },
      list: ['[redacted]'],
    });
  });

  it('leaves other values alone', () => {
    const date = new Date(0);
    expect(redactValue(42)).toBe(42);
    expect(redactValue(null)).toBeNull();
    expect(redactValue(date)).toBe(date);
  });
});
