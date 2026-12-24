// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FetchLike, ProviderError, ResponseLike, requestJson } from './http';
import { fakeFetch, noSleep } from './testing';

const post = { method: 'POST' as const, headers: {}, body: { a: 1 } };

/** An answer that is about to come: `text` is what there is of it. */
const answer = (text: () => Promise<string>): ResponseLike => ({
  ok: true,
  status: 200,
  headers: { get: (): null => null },
  text,
});

afterEach(() => {
  vi.useRealTimers();
});

describe('requestJson', () => {
  it('sends JSON and parses the response', async () => {
    const fetch = fakeFetch([{ body: { ok: true } }]);
    await expect(
      requestJson('https://api.example/x', post, { fetch }),
    ).resolves.toEqual({ ok: true });
    expect(fetch.requests[0]).toMatchObject({
      url: 'https://api.example/x',
      method: 'POST',
      body: { a: 1 },
    });
  });

  it('retries rate limits, server errors and network failures', async () => {
    const sleep = vi.fn(noSleep);
    const fetch = fakeFetch([
      {
        status: 429,
        body: { error: { message: 'slow down' } },
        headers: { 'retry-after': '2' },
      },
      new TypeError('fetch failed'),
      { body: { ok: 1 } },
    ]);
    await expect(
      requestJson('https://api.example/x', post, { fetch, sleep, retries: 2 }),
    ).resolves.toEqual({ ok: 1 });
    expect(fetch.requests).toHaveLength(3);
    expect(sleep).toHaveBeenNthCalledWith(1, 2000); // from retry-after
    expect(sleep).toHaveBeenNthCalledWith(2, 2000); // backoff, second attempt
  });

  it('gives up after the last retry with the provider’s message', async () => {
    const fetch = fakeFetch([
      { status: 503, body: { error: { message: 'overloaded' } } },
      { status: 503, body: { error: { message: 'overloaded' } } },
    ]);
    const error = await requestJson<never>('https://api.example/x', post, {
      fetch,
      sleep: noSleep,
      retries: 1,
    }).catch((e: ProviderError) => e);
    expect(error).toBeInstanceOf(ProviderError);
    // the log begins with it
    expect(error.name).toBe('ProviderError');
    expect(error.status).toBe(503);
    expect(error.message).toBe('api.example returned HTTP 503: overloaded');
  });

  it('does not retry client errors, and redacts keys echoed back', async () => {
    const fetch = fakeFetch([
      {
        status: 401,
        body: {
          error: {
            message: 'Incorrect API key provided: sk-proj-abcdefghijklmnop',
          },
        },
      },
    ]);
    const error = await requestJson<never>('https://api.example/x', post, {
      fetch,
      sleep: noSleep,
    }).catch((e: ProviderError) => e);
    expect(fetch.requests).toHaveLength(1);
    expect(error.message).toContain('rejected the API key (HTTP 401)');
    expect(error.message).not.toContain('abcdefghijklmnop');
  });

  it('tries three times, one and two seconds after a failure', async () => {
    vi.useFakeTimers();
    const fetch = fakeFetch(
      [500, 500, 500].map((status) => ({ status, body: '' })),
    );
    const failed = expect(
      requestJson('https://api.example/x', post, { fetch }),
    ).rejects.toThrow(new ProviderError('api.example returned HTTP 500.'));
    for (const [ms, requests] of [
      [999, 1],
      [1, 2],
      [1_999, 2],
      [1, 3],
    ]) {
      await vi.advanceTimersByTimeAsync(ms);
      expect(fetch.requests).toHaveLength(requests);
    }
    await failed;
    // no time limit is left running
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    [401, 'rejected the API key (HTTP 401)'],
    [403, 'rejected the API key (HTTP 403)'],
    [404, 'returned HTTP 404; check the model name and base URL'],
    [429, 'reported a rate limit or exhausted quota (HTTP 429)'],
    [418, 'returned HTTP 418'],
  ])('says what the status %d means', async (status, meaning) => {
    await expect(
      requestJson('https://api.example/x', post, {
        fetch: fakeFetch([{ status, body: { error: 'because' } }]),
        retries: 0,
      }),
    ).rejects.toThrow(new ProviderError(`api.example ${meaning}: because`));
  });

  it('does not ask again for an answer that is not JSON', async () => {
    const fetch = fakeFetch([{ body: '<h1>Welcome</h1>' }]);
    await expect(
      requestJson('https://api.example/x', post, { fetch, sleep: noSleep }),
    ).rejects.toMatchObject({
      message: 'api.example returned a response that is not JSON.',
      status: 200,
    });
    expect(fetch.requests).toHaveLength(1);
  });

  it.each([
    ['a text', { error: 'no such model' }, 'no such model'],
    ['a message of its own', { message: 'not found' }, 'not found'],
    ['no message', { error: { code: 7 } }, '{"error":{"code":7}}'],
    ['null', 'null', 'null'],
    ['no JSON', ' <h1>Not here</h1>\n', '<h1>Not here</h1>'],
    ['a long page', 'x'.repeat(5_000), 'x'.repeat(300)],
  ])('finds the reason in an answer with %s', async (_what, body, reason) => {
    await expect(
      requestJson('https://api.example/x', post, {
        fetch: fakeFetch([{ status: 404, body }]),
      }),
    ).rejects.toThrow(
      new ProviderError(
        `api.example returned HTTP 404; check the model name and base URL: ${reason}`,
      ),
    );
  });

  it('gives the status alone if the answer is empty', async () => {
    await expect(
      requestJson('https://api.example/x', post, {
        fetch: fakeFetch([{ status: 400, body: '' }]),
      }),
    ).rejects.toThrow(new ProviderError('api.example returned HTTP 400.'));
  });

  it('waits as long as the provider asks for, but not for ever', async () => {
    const inTenSeconds = new Date(Date.now() + 10_000).toUTCString();
    const waits: number[] = [];
    const headers = ['7', inTenSeconds, '3600', '0', 'soon', '-1'].map(
      (wait): Record<string, string> => ({ 'retry-after': wait }),
    );
    for (const said of [...headers, {}]) {
      const failure = { status: 429, body: '', headers: said };
      await requestJson('https://api.example/x', post, {
        fetch: fakeFetch([failure, { body: {} }]),
        sleep: async (ms) => void waits.push(ms),
      });
    }
    const [seconds, date, hour, none, ...unclear] = waits;
    expect(seconds).toBe(7_000);
    // the header has no milliseconds
    expect(date).toBeGreaterThan(8_000);
    expect(date).toBeLessThanOrEqual(10_000);
    expect(hour).toBe(30_000);
    expect(none).toBe(0);
    // words, a time in the past, and nothing at all
    expect(unclear).toEqual([1_000, 1_000, 1_000]);
  });

  it('says so if the address is not one', async () => {
    await expect(
      requestJson('nowhere', post, {
        fetch: fakeFetch([new TypeError('Failed to parse URL')]),
        retries: 0,
      }),
    ).rejects.toThrow('Could not reach the provider: Failed to parse URL');
  });

  it('waits five minutes for an answer', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(() => new Promise<never>(() => undefined));
    const failed = expect(
      requestJson('https://api.example/x', post, { fetch, retries: 0 }),
    ).rejects.toThrow(
      new ProviderError('The request to api.example timed out after 300 s.'),
    );
    await vi.advanceTimersByTimeAsync(299_999);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await failed;
  });

  it('reports a timeout', async () => {
    // never answers; rejects once the request is aborted, as fetch does
    const fetch: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
        );
      });
    await expect(
      requestJson('https://api.example/x', post, {
        fetch,
        timeoutMs: 10,
        retries: 0,
      }),
    ).rejects.toThrow('The request to api.example timed out');
  });

  it('does not wait longer for a fetch that ignores its signal', async () => {
    const never = new Promise<never>(() => undefined);
    // an answer whose text never comes does not end the wait
    const withoutText = answer(() => never);
    for (const silent of [never, Promise.resolve(withoutText)]) {
      const asked = vi.fn(() => silent);
      await expect(
        requestJson('https://api.example/x', post, {
          fetch: asked,
          sleep: noSleep,
          timeoutMs: 10,
          retries: 1,
        }),
      ).rejects.toThrow('The request to api.example timed out');
      expect(asked).toHaveBeenCalledTimes(2);
    }
  });

  it('asks again if the answer breaks off', async () => {
    const text = vi
      .fn<[], Promise<string>>()
      .mockRejectedValueOnce(new TypeError('terminated'))
      .mockResolvedValueOnce('{"ok":true}');
    const fetch = vi.fn(() => Promise.resolve(answer(text)));
    await expect(
      requestJson('https://api.example/x', post, { fetch, sleep: noSleep }),
    ).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
