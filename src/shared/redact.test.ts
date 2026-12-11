import { describe, expect, it } from 'vitest';

import { redactSecrets } from './redact';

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
