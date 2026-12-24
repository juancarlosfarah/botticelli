// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { reasonOf, redactSecrets, redactValue } from './redact';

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
      'GET https://example.org/?token=abc&api_key=d"e and page?apikey=f g',
      'GET https://example.org/?token=[redacted]&api_key=[redacted]"e and page?apikey=[redacted] g',
    ],
    [
      'Authorization: Bearer  abc.def.ghi-123456',
      'Authorization: Bearer  [redacted]',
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

describe('reasonOf', () => {
  it('takes the message of an error, and anything else as it is', () => {
    expect(reasonOf(new Error('disk full'))).toBe('disk full');
    expect(reasonOf('disk full')).toBe('disk full');
    expect(reasonOf(undefined)).toBe('undefined');
  });

  it('keeps keys to itself', () => {
    expect(reasonOf(new Error('sk-ant-api03-ABCDEFGHIJKLMNOP refused'))).toBe(
      '[redacted] refused',
    );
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

  it('knows secrets by their names', () => {
    const secrets = {
      api_key: 1,
      'x-goog-api-key': 'a',
      accessToken: 'b',
      password: 'c',
      clientSecret: 'd',
    };
    const others = { maxTokens: 100, tokenCount: 7, key: 'Enter' };
    expect(redactValue({ ...secrets, ...others })).toEqual({
      ...Object.fromEntries(
        Object.keys(secrets).map((name) => [name, '[redacted]']),
      ),
      ...others,
    });
  });

  it('goes as deep as the log, which shows six levels', () => {
    const secret = { password: 'anything' };
    expect(
      JSON.stringify(redactValue({ a: { b: { c: { d: [secret] } } } })),
    ).toBe('{"a":{"b":{"c":{"d":[{"password":"[redacted]"}]}}}}');
    // and comes to an end with a value that contains itself
    const loop: Record<string, unknown> = {};
    Object.assign(loop, { list: [loop], loop });
    expect(() => redactValue(loop)).not.toThrow();
  });

  it('copes with an error that does not say where it comes from', () => {
    const error = new Error('refused');
    error.stack = undefined;
    const copy = redactValue(error) as Error;
    expect([copy.message, copy.stack]).toEqual(['refused', undefined]);
  });

  it('leaves other values alone', () => {
    const date = new Date(0);
    expect(redactValue(42)).toBe(42);
    expect(redactValue(null)).toBeNull();
    expect(redactValue(undefined)).toBeUndefined();
    expect(redactValue(date)).toBe(date);
  });
});
