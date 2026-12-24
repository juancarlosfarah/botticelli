// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import type { FetchLike } from './http';

export type RecordedRequest = {
  url: string;
  method?: string;
  headers: Record<string, string>;
  body: unknown;
};

/**
 * A fetch that answers from a queue of responses and records each request,
 * for tests. A response is a status and a JSON body, or an Error to throw.
 */
export function fakeFetch(
  responses: (
    | { status?: number; body: unknown; headers?: Record<string, string> }
    | Error
  )[],
): FetchLike & { requests: RecordedRequest[] } {
  const requests: RecordedRequest[] = [];
  const fetch = (async (url, init) => {
    requests.push({
      url,
      method: init?.method,
      headers: init?.headers ?? {},
      body: init?.body ? JSON.parse(init.body) : undefined,
    });
    const next = responses.shift();
    if (!next) {
      throw new Error(`unexpected request to ${url}`);
    }
    if (next instanceof Error) {
      throw next;
    }
    const text =
      typeof next.body === 'string' ? next.body : JSON.stringify(next.body);
    const status = next.status ?? 200;
    const headers = new Map(
      Object.entries(next.headers ?? {}).map(([name, value]) => [
        name.toLowerCase(),
        value,
      ]),
    );
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: {
        get: (name: string) => headers.get(name.toLowerCase()) ?? null,
      },
      text: async () => text,
    };
  }) as FetchLike & { requests: RecordedRequest[] };
  fetch.requests = requests;
  return fetch;
}

/** Never answers, and rejects once the request is aborted, as fetch does. */
export const silent: FetchLike = (_url, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () =>
      reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
    );
  });

export const noSleep = async (): Promise<void> => undefined;
