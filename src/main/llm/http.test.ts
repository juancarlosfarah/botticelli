// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest';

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
