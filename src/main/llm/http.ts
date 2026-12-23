// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { redactSecrets } from '../../shared/redact';

/** The parts of a fetch Response that are used. */
export type ResponseLike = {
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
};

/** The global fetch, or a stand-in for tests. */
export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<ResponseLike>;

export type HttpOptions = {
  fetch: FetchLike;
  /** Per attempt, including reading the response body. */
  timeoutMs?: number;
  /** Retries after the first attempt, for timeouts, 408/409/429 and 5xx. */
  retries?: number;
  sleep?: (ms: number) => Promise<void>;
};

/** The runtime's fetch (Node.js 18 and later, so Electron's main process). */
// (the @types/node version in use does not declare it)
export const defaultFetch: FetchLike = (input, init) =>
  (globalThis as unknown as { fetch: FetchLike }).fetch(input, init);

/** An error from a model provider, with any secret removed from its message. */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(redactSecrets(message));
    this.name = 'ProviderError';
  }
}

const RETRYABLE_STATUSES = new Set([408, 409, 429, 500, 502, 503, 504, 529]);
const MAX_RETRY_DELAY_MS = 30_000;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const hostOf = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return 'the provider';
  }
};

const backoffMs = (attempt: number): number => 1000 * 2 ** attempt;

class TimeoutError extends Error {}

/**
 * Waits for the work, but not longer than this. Aborting it is not enough: in
 * Electron 25, `fetch` forgets its signal once memory has been cleaned up.
 */
async function within<T>(
  ms: number,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new TimeoutError());
      controller.abort();
    }, ms);
  });
  try {
    return await Promise.race([work(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function retryAfterMs(response: ResponseLike): number | null {
  const header = response.headers.get('retry-after');
  if (!header) {
    return null;
  }
  const seconds = Number(header);
  const ms = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(header) - Date.now();
  return Number.isFinite(ms) && ms >= 0
    ? Math.min(ms, MAX_RETRY_DELAY_MS)
    : null;
}

/** Extracts the provider's own error message from an error response. */
function errorDetail(body: string): string {
  try {
    const json = JSON.parse(body);
    const error = json?.error;
    if (typeof error === 'string') {
      return error;
    }
    if (typeof error?.message === 'string') {
      return error.message;
    }
    if (typeof json?.message === 'string') {
      return json.message;
    }
  } catch {
    // not JSON
  }
  return body.trim().slice(0, 300);
}

function describeFailure(status: number, host: string, detail: string): string {
  const suffix = detail ? `: ${detail}` : '.';
  switch (status) {
    case 401:
    case 403:
      return `${host} rejected the API key (HTTP ${status})${suffix}`;
    case 404:
      return `${host} returned HTTP 404; check the model name and base URL${suffix}`;
    case 429:
      return `${host} reported a rate limit or exhausted quota (HTTP 429)${suffix}`;
    default:
      return `${host} returned HTTP ${status}${suffix}`;
  }
}

/** Sends a JSON request and parses the JSON response, retrying transient failures. */
export async function requestJson<T>(
  url: string,
  init: {
    method: 'GET' | 'POST';
    headers: Record<string, string>;
    body?: unknown;
  },
  options: HttpOptions,
): Promise<T> {
  const {
    fetch,
    timeoutMs = 300_000,
    retries = 2,
    sleep = defaultSleep,
  } = options;
  const host = hostOf(url);

  for (let attempt = 0; ; attempt += 1) {
    // stays 0 if the answer does not come or breaks off, to try again
    let status = 0;
    let delay: number | null = null;
    let failure: ProviderError;
    try {
      const { response, text } = await within(timeoutMs, async (signal) => {
        const answer = await fetch(url, {
          method: init.method,
          headers: init.headers,
          body: init.body === undefined ? undefined : JSON.stringify(init.body),
          signal,
        });
        return { response: answer, text: await answer.text() };
      });
      status = response.status;
      if (response.ok) {
        try {
          return JSON.parse(text) as T;
        } catch {
          throw new ProviderError(
            `${host} returned a response that is not JSON.`,
            status,
          );
        }
      }
      delay = retryAfterMs(response);
      failure = new ProviderError(
        describeFailure(status, host, errorDetail(text)),
        status,
      );
    } catch (error) {
      if (error instanceof ProviderError) {
        throw error;
      }
      failure = new ProviderError(
        error instanceof TimeoutError
          ? `The request to ${host} timed out after ${Math.round(
              timeoutMs / 1000,
            )} s.`
          : `Could not reach ${host}: ${
              error instanceof Error ? error.message : String(error)
            }`,
      );
    }

    const retryable = status === 0 || RETRYABLE_STATUSES.has(status);
    if (!retryable || attempt >= retries) {
      throw failure;
    }
    await sleep(delay ?? backoffMs(attempt));
  }
}
